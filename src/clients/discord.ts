import {
  type APIEmbed,
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  Client,
  Collection,
  ContextMenuCommandBuilder,
  type ContextMenuCommandInteraction,
  channelLink,
  codeBlock,
  DiscordAPIError,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  type Guild,
  type GuildMember,
  type Interaction,
  type JSONEncodable,
  type MessageCreateOptions,
  MessageFlags,
  Partials,
  REST,
  RESTJSONErrorCodes,
  type RESTPostAPIApplicationCommandsJSONBody,
  Routes,
  type SendableChannels,
  type SlashCommandBuilder,
  userMention,
} from "discord.js";
import { AuthError, RolloverError, resolveKoLImage } from "kol.js";
import { isErrorLike, serializeError } from "serialize-error";

import { config } from "../config.js";

function describeCommandError(error: unknown): {
  reply: string;
  alert: boolean;
  ephemeral: boolean;
} {
  if (error instanceof RolloverError) {
    return {
      reply:
        "Kingdom of Loathing is currently down for its daily rollover (maintenance). This usually takes 3-10 minutes, please try again shortly!",
      alert: false,
      ephemeral: true,
    };
  }

  if (error instanceof AuthError) {
    return {
      reply:
        "I was unable to log in to Kingdom of Loathing. This might be a temporary issue, please try again shortly!",
      alert: true,
      ephemeral: false,
    };
  }

  return {
    reply:
      "OAF recovered from a crash trying to process that command. This has been logged, but poke in #mafia-and-scripting if it keeps happening.",
    alert: true,
    ephemeral: false,
  };
}

function safeStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === "bigint" ? v.toString() : v,
  );
}

type SlashCommand = {
  data: Pick<SlashCommandBuilder, "name" | "toJSON">;
  execute: (interaction: ChatInputCommandInteraction) => Promise<unknown>;
  autocomplete?: (interaction: AutocompleteInteraction) => Promise<unknown>;
  init?: () => unknown;
};

type ContextMenuCommand = {
  data: ContextMenuCommandBuilder;
  execute: (interaction: ContextMenuCommandInteraction) => Promise<unknown>;
  init?: () => unknown;
};

export type CommandHandler = SlashCommand | ContextMenuCommand;

function isContextMenuCommand(
  command: CommandHandler,
): command is ContextMenuCommand {
  return command.data instanceof ContextMenuCommandBuilder;
}

function executeCommand(command: CommandHandler, interaction: Interaction) {
  if (isContextMenuCommand(command)) {
    if (interaction.isContextMenuCommand()) return command.execute(interaction);
  } else if (interaction.isChatInputCommand()) {
    return command.execute(interaction);
  }
  throw new Error(`/${command.data.name} cannot handle this interaction`);
}

export class DiscordClient extends Client {
  private clientId: string;
  private alertsQueue: MessageCreateOptions[] = [];
  private alertsChannel: SendableChannels | null = null;
  parka: Date | null = null;

  commands = new Collection<string, CommandHandler>();

  get guild(): Guild | null {
    return this.guilds.cache.get(config.GUILD_ID) ?? null;
  }

  get member(): GuildMember | null {
    return this.guild?.members.cache.get(this.user?.id ?? "") ?? null;
  }

  constructor(clientId: string, token: string, alertsChannelId: string) {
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

    this.setMaxListeners(20);

    this.on(Events.InteractionCreate, (interaction) => {
      void this.handleInteraction(interaction);
    });

    this.on(Events.ClientReady, (client) => {
      void (async () => {
        const channel = await client.channels.fetch(alertsChannelId);
        if (!channel?.isSendable()) return;
        await this.initAlertsChannel(channel);
      })();
    });
  }

  async registerApplicationCommands(
    commands: RESTPostAPIApplicationCommandsJSONBody[],
  ) {
    const rest = new REST({ version: "10" }).setToken(this.token || "");
    await rest.put(Routes.applicationCommands(this.clientId), {
      body: commands,
    });
  }

  async handleInteraction(interaction: Interaction) {
    if ("commandName" in interaction) {
      const command = this.commands.get(interaction.commandName);

      if (!command) {
        await this.alert(
          `No command matching ${interaction.commandName} found`,
          interaction,
        );
        if (interaction.isRepliable()) {
          await interaction.reply(
            `Command not recognised. Something has gone wrong here.`,
          );
        }
        return;
      }

      if (
        interaction.isChatInputCommand() ||
        interaction.isContextMenuCommand()
      ) {
        try {
          await executeCommand(command, interaction);
        } catch (error) {
          const message = describeCommandError(error);
          if (message.alert) {
            await this.alert("Recovered from a crash", interaction, error);
          }
          if (interaction.deferred) {
            await interaction.editReply(message.reply);
          } else if (interaction.replied) {
            await interaction.followUp(message.reply);
          } else {
            await interaction.reply({
              content: message.reply,
              ...(message.ephemeral ? { flags: [MessageFlags.Ephemeral] } : {}),
            });
          }
        }
        return;
      }

      if (interaction.isAutocomplete()) {
        try {
          if (!isContextMenuCommand(command)) {
            await command.autocomplete?.(interaction);
          }
        } catch (error) {
          // "Unknown interaction" errors are expected during autocomplete when
          // the user types faster than we can respond or moves on
          if (
            error instanceof DiscordAPIError &&
            error.code === RESTJSONErrorCodes.UnknownInteraction
          ) {
            return;
          }
          await this.alert(
            "Encountered error during autocomplete",
            interaction,
            error,
          );
        }
        return;
      }

      return;
    }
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

    if (config.DEBUG) {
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

  start(): void {
    void this.login();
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

export const discordClient = new DiscordClient(
  config.CLIENT_ID,
  config.DISCORD_TOKEN,
  config.ALERTS_CHANNEL_ID,
);
