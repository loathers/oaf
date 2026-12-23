import {
  type ChatInputCommandInteraction,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";

export const data = new SlashCommandBuilder()
  .setContexts(InteractionContextType.Guild)
  .setName("rename")
  .setDescription("Renames our beloved O.A.F.")
  .addStringOption((o) =>
    o
      .setName("name")
      .setDescription("Our beloved O.A.F.'s new name")
      .setRequired(true),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  if (!interaction.inCachedGuild()) return;

  if (!interaction.member.roles.cache.has(ctx.config.EXTENDED_TEAM_ROLE_ID)) {
    return void (await interaction.reply({
      content: "You are not permitted to rename me, your beloved O.A.F.",
      flags: [MessageFlags.Ephemeral],
    }));
  }

  const name = interaction.options.getString("name", true);
  const oaf = ctx.discord.member;

  const failed = async () =>
    void (await interaction.reply({
      content: "Sorry, that command didn't work. My name is still my name.",
      flags: [MessageFlags.Ephemeral],
    }));

  if (!oaf) {
    await ctx.discord.alert("Unfortunately, O.A.F. does not exist.");
    return await failed();
  }

  await oaf.setNickname(name);

  if (oaf.nickname !== name) {
    await ctx.discord.alert(
      `${interaction.user.username} tried to change O.A.F.'s name to ${name}, but failed!`,
    );
    return await failed();
  }

  return void (await interaction.reply({
    content: `Done! My name is now ${name}`,
    flags: [MessageFlags.Ephemeral],
  }));
}
