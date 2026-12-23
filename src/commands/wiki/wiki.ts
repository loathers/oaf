import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";
import { getWikiReply } from "../../features/wikiLinks.ts";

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

export async function init(ctx: Context) {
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
