import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";

import { kolClient } from "../../clients/kol.ts";
import { config } from "../../config.ts";
import type { Context } from "../../context.ts";
import { DUNGEON_CLANS } from "../../features/dungeonClans.ts";
import { findPlayer } from "../../features/identifyPlayer.ts";

const PERMITTED_ROLE_IDS = config.WHITELIST_ROLE_IDS.split(",");

export const data = new SlashCommandBuilder()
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

  if (!PERMITTED_ROLE_IDS.some((r) => interaction.member.roles.cache.has(r))) {
    await interaction.reply({
      content: "You are not permitted to edit clan whitelists.",
      flags: [MessageFlags.Ephemeral],
    });
    return;
  }

  kolClient.assertNotRollover();

  await interaction.deferReply();

  const input = interaction.options.getString("player", true);

  if (!input.match(/^<@\d+>$/)) {
    return void (await interaction.editReply(
      `Can only whitelist via user mention, and I don't see a user mention in the string ${input}`,
    ));
  }

  const player = await findPlayer(ctx, { discordId: input.slice(2, -1) });

  if (!player) {
    return void (await interaction.editReply(
      `Couldn't find a kol account associated with discord user ${input}`,
    ));
  }

  for (const dungeonClan of DUNGEON_CLANS) {
    await kolClient.clan.addPlayerToWhitelist(
      player.playerId,
      dungeonClan.id,
      2,
    );
  }

  await interaction.editReply({
    content: `Added player ${player.playerName} (#${player.playerId}) to all managed clan whitelists.`,
  });
}
