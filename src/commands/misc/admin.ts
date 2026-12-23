import {
  type ChatInputCommandInteraction,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";
import { signToken } from "../../utils/jwt.ts";

export const data = new SlashCommandBuilder()
  .setContexts(InteractionContextType.Guild)
  .setName("admin")
  .setDescription("Administrate OAF.");

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  if (!interaction.inCachedGuild()) return;

  if (!interaction.member.roles.cache.has(ctx.config.EXTENDED_TEAM_ROLE_ID)) {
    await interaction.reply({
      content: "You are not permitted to administrate O.A.F.",
      flags: [MessageFlags.Ephemeral],
    });
    return;
  }

  const token = await signToken(
    ctx.config.SALT,
    {
      data: {
        id: interaction.member.user.id,
        name: interaction.member.user.displayName,
        avatar: interaction.member.user.displayAvatarURL(),
      },
    },
    { expiresIn: "5m" },
  );

  await interaction.reply({
    flags: [MessageFlags.Ephemeral],
    content: `https://oaf.loathers.net/login?token=${token}`,
  });
}
