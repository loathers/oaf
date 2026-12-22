import {
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";
import { statsForLevel } from "kol.js";

import { clamp } from "../../utils/general.js";

export const data = new SlashCommandBuilder()
  .setName("level")
  .setDescription("Find the stats and substats needed for a given level.")
  .addIntegerOption((option) =>
    option
      .setName("level")
      .setDescription("The level you are looking to reach.")
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(255),
  );

export async function execute(interaction: ChatInputCommandInteraction) {
  const level = clamp(interaction.options.getInteger("level", true), 1, 255);

  const { mainstat, substat } = statsForLevel(level);

  await interaction.reply(
    `Level ${level}${
      level === 255 ? " (the maximum)" : ""
    } requires ${mainstat.toLocaleString()} mainstat or ${substat.toLocaleString()} total substats.`,
  );
}
