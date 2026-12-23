import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  DiscordAPIError,
  Events,
  inlineCode,
  type Message,
  MessageType,
  RESTJSONErrorCodes,
  SlashCommandBuilder,
  userMention,
} from "discord.js";

import { blankEmbed } from "../../clients/discord.ts";
import { getPissLevel } from "../../clients/iss.ts";
import { WikiSearchError } from "../../clients/wiki.ts";
import type { Context } from "../../context.ts";
import { lf } from "../../utils/general.ts";

const ITEMMATCHER = /\[\[([^[\]]*)\]\]/g;

export const data = new SlashCommandBuilder()
  .setName("wiki")
  .setDescription("Search the KoL wiki for the given term.")
  .addStringOption((option) =>
    option
      .setName("term")
      .setDescription("The term to search for in the wiki.")
      .setRequired(true)
      .setAutocomplete(true),
  );

async function getWikiReply(ctx: Context, query: string) {
  try {
    const embed = await ctx.dol.getEmbed(query);
    if (!embed) {
      return blankEmbed(`"${query}" wasn't found. Please refine your search.`);
    }

    return embed;
  } catch (error) {
    if (!(error instanceof WikiSearchError)) throw error;

    if (error.statusCode === 403) {
      return blankEmbed(
        "The wiki is currently rate limiting the bot. Please try again later.",
      );
    }

    await ctx.discord.alert(
      `Wiki search query failed unexpectedly on step "${error.step}" ${error.url ? `(${error.url})` : ""}`,
      undefined,
      error,
    );
    return blankEmbed(
      "Something is wrong with wiki searching but maintainers have been alerted",
    );
  }
}

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const item = interaction.options.getString("term", true);
  await interaction.deferReply();
  const embed = await getWikiReply(ctx, item);
  await interaction.editReply({
    content: null,
    embeds: [embed],
    allowedMentions: { parse: [], repliedUser: false },
  });
}

const trim = (message: string) =>
  message
    .replace(/^[*_\s\u200B-\u200F\uFEFF]+/, "")
    .replace(/[*_\s\u200B-\u200F\uFEFF]+$/, "");

async function onMessage(ctx: Context, message: Message) {
  if (message.author.bot) return;
  if (!message.channel.isSendable()) return;
  const member = message.member;
  if (!member) return;

  const matches = [...message.content.matchAll(ITEMMATCHER)];

  const queries = matches.map((m) => m[1]).filter((m) => m.length > 0);

  if (queries.length === 0) return;

  let preamble = "";
  let reaction: string | undefined;
  if (
    matches.length > 0 &&
    matches[0][0] === trim(message.content) &&
    message.type !== MessageType.Reply
  ) {
    // Ignore smartasses
    if (message.content.trim() !== trim(message.content)) {
      return;
    }

    reaction = "<:kol_mad:516763545657016320>";
    preamble += `Remember, for this query you could have just run ${inlineCode(
      `/wiki ${matches[0][1]}`,
    )}\n\n`;
  } else {
    reaction = "🔎";
  }

  try {
    await message.react(reaction);
  } catch (error) {
    if (!(error instanceof DiscordAPIError)) throw error;
    if (error.code !== RESTJSONErrorCodes.ReactionWasBlocked) {
      return void (await ctx.discord.alert(
        `Tried to react to an old-style wiki search by ${message.author.toString()}; received error ${error}.`,
      ));
    }

    return void (await message.reply(
      "You blocked me <:kol_mad:516763545657016320>",
    ));
  }

  const considered = queries.slice(0, 3);

  if (considered.length < queries.length) {
    await message.reply({
      content:
        "Detected too many wiki invocations in one message. Returning first three invocations only.",
      allowedMentions: { parse: [], repliedUser: false },
    });
  }

  if (Math.random() < 0.05) {
    preamble += `The ISS piss tank is currently ${await getPissLevel()}% full. `;
  }

  const searchingMessage = await message.reply({
    content: `${preamble}${userMention(
      member.id,
    )} is searching for ${lf.format(considered.map((q) => `"${q}"`))}...`,
    allowedMentions: { parse: [], repliedUser: false },
  });

  const embeds = await Promise.all(
    considered.map((query) => getWikiReply(ctx, query)),
  );

  await searchingMessage.edit({
    content: `${preamble}${userMention(member.id)} searched for...`,
    embeds,
    allowedMentions: {
      parse: [],
    },
  });
}

export async function init(ctx: Context) {
  ctx.discord.on(
    Events.MessageCreate,
    (message) => void onMessage(ctx, message),
  );
  try {
    await ctx.wiki.getAllPageTitles();
  } catch (error) {
    console.error(
      `Wiki page title prefetch failed, autocomplete unavailable: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function autocomplete(
  interaction: AutocompleteInteraction,
  ctx: Context,
) {
  const value = interaction.options.getFocused();
  let pages: string[];
  try {
    pages = await ctx.wiki.getAllPageTitles();
  } catch {
    await interaction.respond([]);
    return;
  }
  const options = pages
    .filter((title) => title.toLowerCase().includes(value.toLowerCase()))
    .sort()
    .slice(0, 25)
    .map((title) => ({ name: title, value: title }));
  await interaction.respond(options);
}
