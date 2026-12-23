import {
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";

export const data = new SlashCommandBuilder()
  .setName("rescan")
  .setDescription("Reload oaf's in-game information from Data of Loathing.");

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  await interaction.deferReply();

  if (await ctx.dol.reload()) {
    return interaction.editReply("Information reloaded from Data of Loathing.");
  }

  return interaction.editReply(
    "Information reloaded too recently, try again later.",
  );
}
