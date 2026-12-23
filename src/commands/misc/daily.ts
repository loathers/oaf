import {
  type ChatInputCommandInteraction,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";
import { postNewsletter } from "../../features/newsletter.ts";

export const data = new SlashCommandBuilder()
  .setContexts(InteractionContextType.Guild)
  .setName("daily")
  .setDescription("Manually trigger the Daily Toot newsletter");

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  if (!interaction.inCachedGuild()) return;

  if (!interaction.member.roles.cache.has(ctx.config.EXTENDED_TEAM_ROLE_ID)) {
    await interaction.reply({
      content: "You are not permitted to trigger the newsletter.",
      flags: [MessageFlags.Ephemeral],
    });
    return;
  }

  ctx.kol.assertNotRollover();

  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
  await postNewsletter(ctx);
  await interaction.editReply("Newsletter posted!");
}
