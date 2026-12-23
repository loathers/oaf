import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";

import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";

export const data = new SlashCommandBuilder()
  .setName("effect")
  .setDescription("Get information about the given effect.")
  .addNumberOption((option) =>
    option
      .setName("effect")
      .setDescription("The KoL effect to query.")
      .setRequired(true)
      .setAutocomplete(true),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const effectId = interaction.options.getNumber("effect", true);
  await interaction.deferReply();

  const effect = ctx.dol.effects.find((i) => i.id === effectId);

  const embed = createEmbed();

  if (!effect) {
    await interaction.editReply({
      content: null,
      embeds: [embed.setDescription("Effect could not be found.")],
    });
    return;
  }

  embed.setTitle(effect.name).setURL(ctx.dol.getWikiLink(effect));

  await effect.addToEmbed(embed);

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
  const focusedValue = interaction.options.getFocused();

  const filtered = ctx.dol.effects
    .map(({ name, id }) => ({ name, value: id }))
    .filter(({ name }) =>
      name.toLowerCase().includes(focusedValue.toLowerCase()),
    )
    .slice(0, 25);
  await interaction.respond(filtered);
}
