import {
  AttachmentBuilder,
  bold,
  ContainerBuilder,
  heading,
  hyperlink,
  MessageFlags,
  SeparatorSpacingSize,
} from "discord.js";
import { type Player as KoLPlayer, resolveKoLImage } from "kol.js";
import type { RaffleResult } from "kol.js/domains/Raffle";
import type { Player } from "../clients/database/types.ts";
import type { Context } from "../context.ts";
import { formatPlayer } from "../utils/discord.ts";
import { renderSvg } from "../utils/svg.ts";

const numberFormat = new Intl.NumberFormat();

export function prizesDrawn(raffle: RaffleResult) {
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

// Discord blows thumbnails up to a fixed size, so a 30px item picture is
// drawn at its own size in the middle of a larger transparent image
async function paddedPicture(url: string, name: string) {
  try {
    const png = await renderSvg(
      `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90"><image href="${url}" x="30" y="30" width="30" height="30" /></svg>`,
    );
    return new AttachmentBuilder(png, { name });
  } catch {
    return null;
  }
}

async function addPrize(
  ctx: Context,
  container: ContainerBuilder,
  place: number,
  id: number,
) {
  const label = place === 1 ? "Today's First Prize" : "Today's Second Prize";
  const item = ctx.dol.findItemById(id);
  if (!item) {
    container.addTextDisplayComponents((t) =>
      t.setContent(heading(`${label}: Unknown item (#${id})`, 2)),
    );
    return null;
  }

  const title = heading(
    `${label}: ${hyperlink(item.name, ctx.dol.getWikiLink(item))}`,
    2,
  );
  const description = await item.getDescription();
  const imageUrl = resolveKoLImage(item.getImagePath());
  const picture = await paddedPicture(imageUrl, `prize-${place}.png`);
  container.addSectionComponents((s) =>
    s
      .addTextDisplayComponents((t) => t.setContent(`${title}\n${description}`))
      .setThumbnailAccessory((t) =>
        t
          .setURL(picture ? `attachment://${picture.name}` : imageUrl)
          .setDescription(item.name),
      ),
  );
  return picture;
}

function addSeparator(container: ContainerBuilder) {
  container.addSeparatorComponents((s) =>
    s.setSpacing(SeparatorSpacingSize.Large),
  );
}

async function addPrizes(
  ctx: Context,
  container: ContainerBuilder,
  raffle: RaffleResult,
) {
  if (raffle.today.first === null || raffle.today.second === null) {
    container
      .addTextDisplayComponents((t) =>
        t.setContent(heading("First Prize: Rollover anticipation!", 2)),
      )
      .addMediaGalleryComponents((g) =>
        g.addItems((i) =>
          // Oprah giving out anticipation to all
          i.setURL("https://i.imgur.com/JNhU5Tt.gif"),
        ),
      );
    return [];
  }

  const first = await addPrize(ctx, container, 1, raffle.today.first);
  addSeparator(container);
  const second = await addPrize(ctx, container, 2, raffle.today.second);
  return [first, second].filter((p) => p !== null);
}

export async function buildRaffleMessage(
  ctx: Context,
  raffle: RaffleResult,
  members: Player[],
) {
  const winners = renderWinners(ctx, raffle, members);
  const container = new ContainerBuilder().addTextDisplayComponents((t) =>
    t.setContent(`${heading("Raffle Winners")}\n\n${winners.join("\n")}`),
  );
  addSeparator(container);
  const files = await addPrizes(ctx, container, raffle);
  return {
    components: [container],
    files,
    flags: MessageFlags.IsComponentsV2,
  } as const;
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
    const item = ctx.dol.findItemById(winner.item);
    const itemName = item
      ? hyperlink(item.name, ctx.dol.getWikiLink(item))
      : `Unknown item (#${winner.item})`;
    return `${winner.place === 1 ? "🥇" : "🥈"} - ${bold(itemName)} won by ${renderWinner(winner.player)} (with ${numberFormat.format(winner.tickets)} tickets)`;
  });
}

async function sendRaffleMessage(ctx: Context, raffle: RaffleResult) {
  const raffleChannel = await getRaffleChannel(ctx);
  if (!raffleChannel) return;

  const winningMembers = await getWinners(ctx, raffle);
  const alertable = await getAlertableWinners(ctx, winningMembers);

  return await raffleChannel.send({
    ...(await buildRaffleMessage(ctx, raffle, winningMembers)),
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
