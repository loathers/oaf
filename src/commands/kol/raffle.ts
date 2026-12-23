import {
  bold,
  type ChatInputCommandInteraction,
  heading,
  MessageFlags,
  messageLink,
  SlashCommandBuilder,
} from "discord.js";
import type { Player as KoLPlayer } from "kol.js";
import { Raffle, type RaffleResult } from "kol.js/domains/Raffle";
import { getPlayersByIdsWithDiscord } from "../../clients/database/players.ts";
import {
  createRaffle,
  createRaffleWin,
  findRaffle,
} from "../../clients/database/raffles.ts";
import type { Player } from "../../clients/database/types.ts";
import { dataOfLoathingClient } from "../../clients/dataOfLoathing.ts";
import { createEmbed, discordClient } from "../../clients/discord.ts";
import { assertNotRollover, kolClient } from "../../clients/kol.ts";
import { config } from "../../config.ts";
import { formatPlayer } from "../../utils/discord.ts";
import { embedForItem } from "../wiki/item.ts";

export const data = new SlashCommandBuilder()
  .setName("raffle")
  .setDescription("See today's raffle prizes and yesterday's winners");

const numberFormat = new Intl.NumberFormat();
const kolRaffle = new Raffle(kolClient);

export async function execute(interaction: ChatInputCommandInteraction) {
  assertNotRollover();

  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
  const { daynumber } = await kolClient.fetchStatus();
  const raffle = await findRaffle(Number(daynumber));

  if (!raffle) {
    // If the rollover post didn't work for whatever reason, just run it now
    await interaction.editReply(
      "Hey, thanks! Rollover post was missing so I'll post it now",
    );
    await postRaffleOnRollover();
    return;
  }

  await interaction.editReply(
    `Results were posted here ${messageLink(config.RAFFLE_CHANNEL_ID, raffle.messageId)}`,
  );
}

async function trackRaffle(raffle: RaffleResult, messageId: string) {
  const { first, second } = raffle.today;

  // Do this only if the raffle has actually loaded
  if (!first || !second) {
    return;
  }

  // Add today to the database
  await createRaffle({
    gameday: raffle.gameday,
    firstPrize: first,
    secondPrize: second,
    messageId: messageId,
  });

  // Update yesterday's winners
  for (const winner of raffle.yesterday) {
    await createRaffleWin({
      gameday: raffle.gameday - 1,
      firstPrize: raffle.yesterday.find((w) => w.place === 1)?.item ?? 0,
      secondPrize: raffle.yesterday.find((w) => w.place === 2)?.item ?? 0,
      playerId: winner.player.id,
      playerName: winner.player.name,
      tickets: winner.tickets,
      place: winner.place,
    });
  }
}

async function buildRaffleEmbeds(raffle: RaffleResult) {
  const embeds = [];

  if (raffle.today.first === null || raffle.today.second === null) {
    embeds.push(
      createEmbed()
        .setTitle("First Prize: Rollover anticipation!")
        // Oprah giving out anticipation to all
        .setImage("https://i.imgur.com/JNhU5Tt.gif"),
    );
    return embeds;
  }

  const first =
    (await embedForItem(raffle.today.first)) ??
    createEmbed().setTitle(`Unknown item (#${raffle.today.first})`);
  first.setTitle(`Today's First Prize: ${first.toJSON().title}`);
  embeds.push(first);

  const second =
    (await embedForItem(raffle.today.second)) ??
    createEmbed().setTitle(`Unknown item (#${raffle.today.second})`);
  second.setTitle(`Today's Second Prize: ${second.toJSON().title}`);
  embeds.push(second);

  return embeds;
}

async function getWinners(raffle: RaffleResult) {
  return await getPlayersByIdsWithDiscord(
    raffle.yesterday.map((prize) => prize.player.id),
  );
}

async function getAlertableWinners(players: Player[]) {
  const role = await discordClient.guild?.roles.fetch(config.LISTENER_ROLE_ID);
  if (!role) return [];
  return players
    .map((p) => p.discordId)
    .filter((s) => s !== null)
    .filter((s) => role.members.has(s));
}

async function getRaffleChannel() {
  const guild = await discordClient.guilds.fetch(config.GUILD_ID);
  const raffleChannel = guild?.channels.cache.get(config.RAFFLE_CHANNEL_ID);

  if (!raffleChannel?.isTextBased()) {
    await discordClient.alert("Raffle channel not found or not text-based");
    return null;
  }

  return raffleChannel;
}

function renderWinners(raffle: RaffleResult, members: Player[]) {
  const renderWinner = (p: KoLPlayer) =>
    formatPlayer(members.find((m) => m.playerId === p.id) ?? p, p.id);

  return raffle.yesterday.map((winner) => {
    const itemName =
      dataOfLoathingClient.findItemById(winner.item)?.name ??
      `Unknown item (#${winner.item})`;
    return `${winner.place === 1 ? "🥇" : "🥈"} - ${bold(itemName)} won by ${renderWinner(winner.player)} (with ${numberFormat.format(winner.tickets)} tickets)`;
  });
}

async function sendRaffleMessage(raffle: RaffleResult) {
  const raffleChannel = await getRaffleChannel();
  if (!raffleChannel) return;

  const winningMembers = await getWinners(raffle);
  const alertable = await getAlertableWinners(winningMembers);

  const winners = renderWinners(raffle, winningMembers);

  return await raffleChannel.send({
    content: `${heading("Raffle Winners")}\n\n${winners.join("\n")}`,
    embeds: await buildRaffleEmbeds(raffle),
    allowedMentions: { users: alertable },
  });
}

export async function postRaffleOnRollover(): Promise<{
  channelId: string;
  id: string;
} | null> {
  const { daynumber } = await kolClient.fetchStatus();
  const existing = await findRaffle(Number(daynumber));

  if (existing) {
    return { channelId: config.RAFFLE_CHANNEL_ID, id: existing.messageId };
  }

  const raffle = await kolRaffle.getRaffle();

  const message = await sendRaffleMessage(raffle);

  if (!message) return null;

  await trackRaffle(raffle, message.id);

  return message;
}
