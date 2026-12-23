import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";

import { dataOfLoathingClient } from "../../clients/dataOfLoathing.ts";
import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";
import { itemAutocomplete, itemOption } from "../../utils/commandOptions.ts";

export const data = new SlashCommandBuilder()
  .setName("item")
  .setDescription("Get information about the given item.")
  .addIntegerOption(itemOption());

export async function embedForItem(id: number) {
  const item = dataOfLoathingClient.findItemById(id);
  if (!item) return null;
  const embed = createEmbed();
  embed.setTitle(item.name).setURL(dataOfLoathingClient.getWikiLink(item));
  await item.addToEmbed(embed);
  return embed;
}

export async function execute(interaction: ChatInputCommandInteraction) {
  const itemId = interaction.options.getInteger("item", true);
  await interaction.deferReply();

  const embed = await embedForItem(itemId);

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
