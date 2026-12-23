import {
  bold,
  type ChatInputCommandInteraction,
  heading,
  MessageFlags,
  messageLink,
  SlashCommandBuilder,
} from "discord.js";
import type { Player as KoLPlayer } from "kol.js";
import type { RaffleResult } from "kol.js/domains/Raffle";
import type { Player } from "../../clients/database/types.ts";
import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";
import { formatPlayer } from "../../utils/discord.ts";
import { embedForItem } from "../wiki/item.ts";

export const data = new SlashCommandBuilder()
  .setName("raffle")
  .setDescription("See today's raffle prizes and yesterday's winners");

const numberFormat = new Intl.NumberFormat();
export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  ctx.kol.assertNotRollover();

  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
  const { daynumber } = await ctx.kol.fetchStatus();
  const raffle = await ctx.db.raffles.findRaffle(Number(daynumber));

  if (!raffle) {
    // Nothing is recorded until the prizes are drawn, so posting now would
    // post again on every /raffle until then
    if (!prizesDrawn(await ctx.kol.raffle.getRaffle())) {
      await interaction.editReply(
        "Today's prizes haven't been drawn yet. Try again in a bit!",
      );
      return;
    }

    // If the rollover post didn't work for whatever reason, just run it now
    await interaction.editReply(
      "Hey, thanks! Rollover post was missing so I'll post it now",
    );
    await postRaffleOnRollover(ctx);
    return;
  }

  await interaction.editReply(
    `Results were posted here ${messageLink(ctx.config.RAFFLE_CHANNEL_ID, raffle.messageId, ctx.config.GUILD_ID)}`,
  );
}

function prizesDrawn(raffle: RaffleResult) {
  return raffle.today.first !== null && raffle.today.second !== null;
}

async function trackRaffle(
  ctx: Context,
  raffle: RaffleResult,
  messageId: string,
) {
  const { first, second } = raffle.today;

  // Do this only if the raffle has actually loaded
  if (!first || !second) {
    return;
  }

  // Add today to the database
  await ctx.db.raffles.createRaffle({
    gameday: raffle.gameday,
    firstPrize: first,
    secondPrize: second,
    messageId: messageId,
  });

  // Update yesterday's winners
  for (const winner of raffle.yesterday) {
    await ctx.db.raffles.createRaffleWin({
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

async function buildRaffleEmbeds(ctx: Context, raffle: RaffleResult) {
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
    (await embedForItem(ctx, raffle.today.first)) ??
    createEmbed().setTitle(`Unknown item (#${raffle.today.first})`);
  first.setTitle(`Today's First Prize: ${first.toJSON().title}`);
  embeds.push(first);

  const second =
    (await embedForItem(ctx, raffle.today.second)) ??
    createEmbed().setTitle(`Unknown item (#${raffle.today.second})`);
  second.setTitle(`Today's Second Prize: ${second.toJSON().title}`);
  embeds.push(second);

  return embeds;
}

async function getWinners(ctx: Context, raffle: RaffleResult) {
  return await ctx.db.players.getPlayersByIdsWithDiscord(
    raffle.yesterday.map((prize) => prize.player.id),
  );
}

async function getAlertableWinners(ctx: Context, players: Player[]) {
  const role = await ctx.discord.guild?.roles.fetch(
    ctx.config.LISTENER_ROLE_ID,
  );
  if (!role) return [];
  return players
    .map((p) => p.discordId)
    .filter((s) => s !== null)
    .filter((s) => role.members.has(s));
}

async function getRaffleChannel(ctx: Context) {
  const guild = await ctx.discord.guilds.fetch(ctx.config.GUILD_ID);
  const raffleChannel = guild?.channels.cache.get(ctx.config.RAFFLE_CHANNEL_ID);

  if (!raffleChannel?.isTextBased()) {
    await ctx.discord.alert("Raffle channel not found or not text-based");
    return null;
  }

  return raffleChannel;
}

function renderWinners(ctx: Context, raffle: RaffleResult, members: Player[]) {
  const renderWinner = (p: KoLPlayer) =>
    formatPlayer(members.find((m) => m.playerId === p.id) ?? p, p.id);

  return raffle.yesterday.map((winner) => {
    const itemName =
      ctx.dol.findItemById(winner.item)?.name ??
      `Unknown item (#${winner.item})`;
    return `${winner.place === 1 ? "🥇" : "🥈"} - ${bold(itemName)} won by ${renderWinner(winner.player)} (with ${numberFormat.format(winner.tickets)} tickets)`;
  });
}

async function sendRaffleMessage(ctx: Context, raffle: RaffleResult) {
  const raffleChannel = await getRaffleChannel(ctx);
  if (!raffleChannel) return;

  const winningMembers = await getWinners(ctx, raffle);
  const alertable = await getAlertableWinners(ctx, winningMembers);

  const winners = renderWinners(ctx, raffle, winningMembers);

  return await raffleChannel.send({
    content: `${heading("Raffle Winners")}\n\n${winners.join("\n")}`,
    embeds: await buildRaffleEmbeds(ctx, raffle),
    allowedMentions: { users: alertable },
  });
}

export async function postRaffleOnRollover(ctx: Context): Promise<{
  channelId: string;
  id: string;
} | null> {
  const { daynumber } = await ctx.kol.fetchStatus();
  const existing = await ctx.db.raffles.findRaffle(Number(daynumber));

  if (existing) {
    return { channelId: ctx.config.RAFFLE_CHANNEL_ID, id: existing.messageId };
  }

  const raffle = await ctx.kol.raffle.getRaffle();

  const message = await sendRaffleMessage(ctx, raffle);

  if (!message) return null;

  await trackRaffle(ctx, raffle, message.id);

  return message;
}
