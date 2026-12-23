import { once } from "node:events";
import {
  type APIEmbed,
  Client,
  channelLink,
  codeBlock,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  type Guild,
  type GuildMember,
  type Interaction,
  type JSONEncodable,
  type MessageCreateOptions,
  Partials,
  REST,
  type RESTPostAPIApplicationCommandsJSONBody,
  Routes,
  type SendableChannels,
  userMention,
} from "discord.js";
import { resolveKoLImage } from "kol.js";
import { isErrorLike, serializeError } from "serialize-error";

import { config } from "../config.ts";

function safeStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === "bigint" ? v.toString() : v,
  );
}

export class DiscordClient extends Client {
  private clientId: string;
  private alertsChannelId: string;
  private guildId: string;
  private debug: boolean;
  private alertsQueue: MessageCreateOptions[] = [];
  private alertsChannel: SendableChannels | null = null;
  parka: Date | null = null;

  get guild(): Guild | null {
    return this.guilds.cache.get(this.guildId) ?? null;
  }

  get member(): GuildMember | null {
    return this.guild?.members.cache.get(this.user?.id ?? "") ?? null;
  }

  constructor({
    clientId,
    token,
    alertsChannelId,
    guildId,
    debug,
  }: {
    clientId: string;
    token: string;
    alertsChannelId: string;
    guildId: string;
    debug: boolean;
  }) {
    super({
      partials: [Partials.Message, Partials.Reaction, Partials.User],
      intents: [
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.DirectMessages,
      ],
    });

    this.clientId = clientId;
    this.token = token;
    this.alertsChannelId = alertsChannelId;
    this.guildId = guildId;
    this.debug = debug;
  }

  async registerApplicationCommands(
    commands: RESTPostAPIApplicationCommandsJSONBody[],
  ) {
    const rest = new REST({ version: "10" }).setToken(this.token || "");
    await rest.put(Routes.applicationCommands(this.clientId), {
      body: commands,
    });
  }

  async initAlertsChannel(channel: SendableChannels) {
    this.alertsChannel = channel;
    while (this.alertsQueue.length > 0) {
      const alert = this.alertsQueue.shift();
      if (!alert) break;
      await this.alertsChannel.send(alert);
    }
  }

  async alert(
    content: string | MessageCreateOptions,
    interaction?: Interaction,
    error?: unknown,
  ) {
    const description =
      typeof content === "string" ? content : (content.content ?? "");
    if (!interaction) {
      console.warn(description);
    } else if (error) {
      console.error(description, error);
    } else {
      console.error(description);
    }

    if (this.debug) {
      return;
    }

    const embeds: JSONEncodable<APIEmbed>[] = [];

    if (interaction) {
      const commandRun = interaction.isChatInputCommand()
        ? interaction.toString()
        : safeStringify(interaction);
      const fields = [
        { name: "Command run", value: commandRun },
        { name: "User", value: userMention(interaction.user.id) },
      ];

      if (interaction.isCommand())
        fields.push({
          name: "Channel",
          value: channelLink(interaction.channelId),
        });

      embeds.push(
        new EmbedBuilder().setTitle("Circumstances").addFields(fields),
      );
    }

    if (error !== undefined) {
      if (isErrorLike(error)) {
        const fields = Object.entries(serializeError(error)).map(([k, v]) => ({
          name: k,
          value: codeBlock(safeStringify(v)),
        }));
        embeds.push(new EmbedBuilder().setTitle("Error").addFields(fields));
      } else {
        embeds.push(
          new EmbedBuilder()
            .setTitle("Error")
            .setDescription(codeBlock(safeStringify(error))),
        );
      }
    }

    const alert: MessageCreateOptions = {
      ...(typeof content === "string" ? { content } : content),
      embeds: [
        ...(typeof content === "string" ? [] : (content.embeds ?? [])),
        ...embeds,
      ],
      allowedMentions: { users: [] },
    };

    if (!this.alertsChannel) {
      console.warn("Queuing alert as no channel initialised yet");
      this.alertsQueue.push(alert);
      return;
    }

    return await this.alertsChannel.send(alert);
  }

  async start(): Promise<Client<true>> {
    const ready = once(this, Events.ClientReady) as Promise<[Client<true>]>;
    await this.login();
    const [client] = await ready;

    const channel = await client.channels.fetch(this.alertsChannelId);
    if (channel?.isSendable()) await this.initAlertsChannel(channel);

    return client;
  }
}

const OAF_ICON = resolveKoLImage("/itemimages/oaf.gif");

export const createEmbed = () =>
  new EmbedBuilder().setFooter({
    text: "Help fund our servers! loathers.net/contribute",
    iconURL: OAF_ICON,
  });

export const blankEmbed = (description: string) =>
  createEmbed().setDescription(description);

export const discordClient = new DiscordClient({
  clientId: config.CLIENT_ID,
  token: config.DISCORD_TOKEN,
  alertsChannelId: config.ALERTS_CHANNEL_ID,
  guildId: config.GUILD_ID,
  debug: config.DEBUG,
});
