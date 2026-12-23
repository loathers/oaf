import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";

import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";

export const data = new SlashCommandBuilder()
  .setName("skill")
  .setDescription("Get information about the given skill.")
  .addNumberOption((option) =>
    option
      .setName("skill")
      .setDescription("The KoL skill to query.")
      .setRequired(true)
      .setAutocomplete(true),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const skillId = interaction.options.getNumber("skill", true);
  await interaction.deferReply();

  const skill = ctx.dol.skills.find((i) => i.id === skillId);

  const embed = createEmbed();

  if (!skill) {
    await interaction.editReply({
      content: null,
      embeds: [embed.setDescription("Skill could not be found.")],
    });
    return;
  }

  embed.setTitle(skill.name).setURL(ctx.dol.getWikiLink(skill));

  await skill.addToEmbed(embed);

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

  const filtered = ctx.dol.skills
    .map(({ name, id }) => ({ name, value: id }))
    .filter(({ name }) =>
      name.toLowerCase().includes(focusedValue.toLowerCase()),
    )
    .slice(0, 25);
  await interaction.respond(filtered);
}
