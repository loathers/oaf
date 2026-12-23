import {
  type ChatInputCommandInteraction,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";

import type { Context } from "../../context.ts";
import { DUNGEON_CLANS } from "../../kol/dungeonClans.ts";
import { findPlayer, parseMention } from "../../lib/identifyPlayer.ts";

export const data = new SlashCommandBuilder()
  .setContexts(InteractionContextType.Guild)
  .setName("whitelist")
  .setDescription("Adds a player to the Dreadsylvania clan whitelists.")
  .addStringOption((o) =>
    o
      .setName("player")
      .setDescription(
        "An @mention of the discord account associated with the kol account to whitelist.",
      )
      .setRequired(true),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  if (!interaction.inCachedGuild()) return;

  if (
    !ctx.config.WHITELIST_ROLE_IDS.split(",").some((r) =>
      interaction.member.roles.cache.has(r),
    )
  ) {
    await interaction.reply({
      content: "You are not permitted to edit clan whitelists.",
      flags: [MessageFlags.Ephemeral],
    });
    return;
  }

  ctx.kol.assertNotRollover();

  await interaction.deferReply();

  const input = interaction.options.getString("player", true);

  const discordId = parseMention(input);

  if (!discordId) {
    return void (await interaction.editReply(
      `Can only whitelist via user mention, and I don't see a user mention in the string ${input}`,
    ));
  }

  const player = await findPlayer(ctx, { discordId });

  if (!player) {
    return void (await interaction.editReply(
      `Couldn't find a kol account associated with discord user ${input}`,
    ));
  }

  for (const dungeonClan of DUNGEON_CLANS) {
    await ctx.kol.clan.addPlayerToWhitelist(player.playerId, dungeonClan.id, 2);
  }

  await interaction.editReply({
    content: `Added player ${player.playerName} (#${player.playerId}) to all managed clan whitelists.`,
  });
}
