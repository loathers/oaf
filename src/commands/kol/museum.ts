import {
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  hyperlink,
  SlashCommandBuilder,
} from "discord.js";
import { resolveKoLImage } from "kol.js";

import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";
import { itemAutocomplete, itemOption } from "../../utils/commandOptions.ts";

interface MuseumResponse {
  name: string;
  picture: string;
  plural: string | null;
  description: string;
  collections: Collection[];
}

interface Collection {
  quantity: number;
  rank: number;
  player: Player;
}

interface Player {
  name: string;
  id: number;
}

export const data = new SlashCommandBuilder()
  .setName("museum")
  .setDescription("See the leaderboard for collectors of an item")
  .addIntegerOption(itemOption());

const getRankSymbol = (rank: number) => {
  switch (rank) {
    case 1:
      return "🥇";
    case 2:
      return "🥈";
    case 3:
      return "🥉";
    default:
      return `#${rank}`;
  }
};

export async function execute(interaction: ChatInputCommandInteraction) {
  const id = interaction.options.getInteger("item", true);

  await interaction.deferReply();
  const response = await fetch(`https://museum.loathers.net/api/item/${id}`);

  if (response.status !== 200) {
    await interaction.editReply(
      `Item id ${id} wasn't found on https://museum.loathers.net`,
    );
    return;
  }

  const data = (await response.json()) as MuseumResponse;

  if (data.collections.length === 0) {
    await interaction.editReply(
      `That item exists but no-one has one in their display case!`,
    );
    return;
  }

  const grouped = Map.groupBy(data.collections, (d) => d.rank);
  const ranks = [...grouped.entries()].sort(([a], [b]) => a - b);

  const leaderboard = ranks.map(([r, collection]) => {
    const players = collection.map((c) => c.player.name);
    const playersString = (
      players.length > 4
        ? players.slice(0, 3).concat("and many more...")
        : players
    ).join(", ");
    return `${getRankSymbol(
      r,
    )} - ${playersString} - ${collection[0].quantity.toLocaleString()}`;
  });

  const embed = createEmbed()
    .setTitle(`Museum 🏛️`)
    .addFields({
      name: `Top 10 "${data.name}" Collections`,
      value: leaderboard.join("\n") || "Couldn't find any collections",
    })
    .setThumbnail(resolveKoLImage(`/itemimages/${data.picture}.gif`));

  await interaction.editReply({
    content: `${hyperlink(
      `Browse the full "${data.name}" leaderboard`,
      `https://museum.loathers.net/item/${id}`,
    )}`,
    embeds: [embed],
  });
}

export async function autocomplete(
  interaction: AutocompleteInteraction,
  ctx: Context,
) {
  await interaction.respond(
    itemAutocomplete(ctx, interaction.options.getFocused()),
  );
}
