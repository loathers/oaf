import {
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
} from "discord.js";
import { JoinClanError } from "kol.js";
import type { Context } from "../../context.ts";
import { constructDreadStatusMessage } from "../../features/dungeonStatus.ts";

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  ctx.kol.assertNotRollover();

  await interaction.deferReply();

  try {
    const dreadStatus = (await constructDreadStatusMessage(ctx)).messages;

    await interaction.editReply({
      content: null,
      embeds: [
        {
          title: "Dread Status",
          description: dreadStatus.join("\n"),
        },
      ],
    });
  } catch (error) {
    if (error instanceof JoinClanError) {
      await ctx.discord.alert("Unable to join clan", interaction, error);
      await interaction.editReply(
        `I was unable to join that clan: ${error.message}`,
      );
      return;
    }
    await ctx.discord.alert("Unknown error", interaction, error);
    await interaction.editReply(
      "I was unable to fetch clan status due to an unexpected error.",
    );
  }
}

export const data = new SlashCommandBuilder()
  .setName("status")
  .setDescription(
    "Get the current status of all monitored Dreadsylvania instances.",
  );
