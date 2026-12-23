import {
  type ChatInputCommandInteraction,
  inlineCode,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";
import { processClaim } from "../../lib/claim.ts";

export const data = new SlashCommandBuilder()
  .setName("claim")
  .setDescription("Claim a KoL player account.")
  .addStringOption((option) =>
    option
      .setName("token")
      .setDescription("The token that I sent you")
      .setRequired(false),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const token = interaction.options.getString("token", false);

  if (!token) {
    await interaction.reply({
      content: `Get a verification token by sending ${inlineCode(
        `/msg ${ctx.config.KOL_USER.replaceAll(" ", "_")} claim`,
      )} in chat`,
      flags: [MessageFlags.Ephemeral],
    });
    return;
  }

  ctx.kol.assertNotRollover();

  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

  const guild =
    interaction.guild || (await ctx.discord.guilds.fetch(ctx.config.GUILD_ID));
  const member = await guild.members.fetch(interaction.user.id);

  const result = await processClaim(ctx, token, interaction.user.id, member);

  await interaction.editReply(
    result ??
      "I couldn't find the player that code belongs to. Please try again later.",
  );
}
