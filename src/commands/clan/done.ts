import {
  type ChatInputCommandInteraction,
  italic,
  SlashCommandBuilder,
} from "discord.js";
import { database } from "../../clients/database/client.ts";
import type { Context } from "../../context.ts";
import { identifyPlayer } from "../../features/identifyPlayer.ts";

export const data = new SlashCommandBuilder()
  .setName("done")
  .setDescription("Set whether a player is done with Dreadsylvania skills.")
  .addStringOption((option) =>
    option
      .setName("player")
      .setDescription("The player to set as done with skills.")
      .setRequired(true),
  )
  .addBooleanOption((option) =>
    option
      .setName("done")
      .setDescription("Whether the player is done or not (default: true)")
      .setRequired(false),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const input = interaction.options.getString("player", true);
  const doneWithSkills = interaction.options.getBoolean("done", false) ?? true;

  await interaction.deferReply();

  const identification = await identifyPlayer(ctx, input);

  if (typeof identification === "string") {
    await interaction.editReply(identification);
    return;
  }

  const [player] = identification;

  await database.players.setPlayerDoneWithSkills(
    player.id,
    player.name,
    doneWithSkills,
  );

  await interaction.editReply(
    `${doneWithSkills ? "Added" : "Removed"} user ${italic(player.name)} ${
      doneWithSkills ? "to" : "from"
    } the list of players done with skills.`,
  );
}
