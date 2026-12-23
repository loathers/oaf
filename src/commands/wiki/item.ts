import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";

import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";
import { embedForItem } from "../../lib/itemEmbed.ts";
import { itemAutocomplete, itemOption } from "../../utils/commandOptions.ts";

export const data = new SlashCommandBuilder()
  .setName("item")
  .setDescription("Get information about the given item.")
  .addIntegerOption(itemOption());

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const itemId = interaction.options.getInteger("item", true);
  await interaction.deferReply();

  const embed = await embedForItem(ctx, itemId);

  if (!embed) {
    await interaction.editReply({
      content: null,
      embeds: [createEmbed().setDescription("Item could not be found.")],
    });
    return;
  }

  await interaction.editReply({
    content: null,
    embeds: [embed],
    allowedMentions: { parse: [], repliedUser: false },
  });
}

export async function autocomplete(
  interaction: AutocompleteInteraction,
  ctx: Context,
) {
  await interaction.respond(
    itemAutocomplete(ctx, interaction.options.getFocused()),
  );
}
