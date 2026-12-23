import {
  bold,
  type ChatInputCommandInteraction,
  SlashCommandBuilder,
  underline,
} from "discord.js";
import type { Player } from "../../clients/database/types.ts";
import type { Context } from "../../context.ts";
import { formatPlayer } from "../../utils/discord.ts";

const BASE_CLASSES = [
  "Seal Clubber",
  "Turtle Tamer",
  "Pastamancer",
  "Sauceror",
  "Disco Bandit",
  "Accordion Thief",
] as const;

export const data = new SlashCommandBuilder()
  .setName("brains")
  .setDescription(
    "Find players whose brains can be drained for Dreadsylvania skills.",
  );

/**
 * @param players List of players to format
 * @returns A text list of players formatted for Discord and trimmed to a maximum of 1024 characters as per API requirements
 */
function formatPlayerList(players: Player[]) {
  if (players.length === 0) return "None available.";

  let output = "";

  for (const player of players.toSorted((a, b) =>
    a.playerName.localeCompare(b.playerName, undefined, {
      sensitivity: "base",
    }),
  )) {
    const formattedPlayer = formatPlayer(player);
    if (output.length + formattedPlayer.length > 1020) {
      return `${output}...`;
    }
    output += `${formattedPlayer}\n`;
  }

  return output.slice(0, -1);
}

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  ctx.kol.assertNotRollover();

  await interaction.deferReply();

  const classToPlayers = Object.fromEntries(
    BASE_CLASSES.map((c) => [c, [] as Player[]]),
  );

  const players = await ctx.db.players.getPlayersEligibleForBrains();

  const nameUpdates = [];

  for (const player of players) {
    const current = await ctx.kol.players.fetch(player.playerId);

    // If not found, continue
    if (!current) continue;

    // While we're here, let's update any player name changes
    if (current.name !== player.playerName) {
      nameUpdates.push({ playerId: player.playerId, name: current.name });
    }

    // Lower than level 15
    if (current.level < 15) continue;
    // Not in a standard class
    if (!(current.kolClass in classToPlayers)) continue;

    classToPlayers[current.kolClass].push(player);
  }

  await interaction.editReply({
    content: null,
    embeds: [
      {
        title: "Potentially available brains",
        description:
          "Captain Scotch, kenny kamAKAzi, and 3BH can pilot dread multis for any class of brain, subject to multi restrictions.",
        fields: BASE_CLASSES.map((playerClass) => ({
          name: bold(underline(playerClass)),
          value: formatPlayerList(classToPlayers[playerClass]),
          inline: true,
        })),
      },
    ],
  });

  await ctx.db.players.batchUpdatePlayerNames(nameUpdates);
}
