import type { MessageCreateOptions } from "discord.js";
import { LoathingDate } from "kol.js";
import {
  type JoustOdds,
  KNIGHTS,
  type RenaissanceTimes,
} from "kol.js/domains/RenaissanceTimes";

import { createEmbed } from "../clients/discord.ts";
import type { Context } from "../context.ts";
import {
  getTowerStatus,
  TIME_TWITCHING_TOOLBELT,
} from "../kol/timeTwitchingTower.ts";

// Results older than this (e.g. history seen after downtime) are recorded but
// not announced.
const ANNOUNCE_WINDOW = 2 * 60 * 60 * 1000;

type CheckResult = "news" | "quiet" | "skip";

const HOUR = 60 * 60 * 1000;
const RETRY_DELAY = 60 * 1000;
const MAX_RETRIES = 15;

// Jousts turn over on the hour, so poll just after each hour and retry every
// minute until the expected update lands.
export function nextCheck(
  now: Date,
  result: CheckResult,
  retries: number,
): { delay: number; retries: number } {
  if (result === "quiet" && retries < MAX_RETRIES) {
    return { delay: RETRY_DELAY, retries: retries + 1 };
  }

  const nextHour = (Math.floor(now.getTime() / HOUR) + 1) * HOUR;
  return { delay: nextHour + RETRY_DELAY - now.getTime(), retries: 0 };
}

async function post(ctx: Context, message: string | MessageCreateOptions) {
  if (!ctx.config.JOUST_CHANNEL_ID) return;
  const guild = await ctx.discord.guilds.fetch(ctx.config.GUILD_ID);
  const channel = guild?.channels.cache.get(ctx.config.JOUST_CHANNEL_ID);

  if (!channel?.isTextBased()) {
    await ctx.discord.alert(
      "Jousting: announcement channel not found or not text-based",
    );
    return;
  }

  await channel.send(message);
}

function oddsMessage(odds: JoustOdds): MessageCreateOptions {
  return {
    content:
      "⚔️ Odds are up at the Renaissance Times betting counter! The joust starts within the hour.",
    embeds: [
      createEmbed()
        .setTitle("⚔️ Joust Odds")
        .addFields(
          KNIGHTS.map((knight) => ({
            name: knight,
            value: `${odds[knight]}%`,
          })),
        ),
    ],
  };
}

export async function checkJoust(ctx: Context): Promise<CheckResult> {
  if (!ctx.config.JOUST_CHANNEL_ID) return "skip";
  if (ctx.kol.isRollover()) return "skip";

  const toolbelt = await ctx.db.mrStore.getMrStoreItemByName(
    TIME_TWITCHING_TOOLBELT,
  );
  const status = getTowerStatus(toolbelt, LoathingDate.getRollover());
  if (status !== "open" && status !== "opened") return "skip";

  const now = new Date();

  let counter: Awaited<ReturnType<RenaissanceTimes["getBettingCounter"]>>;
  let state: Awaited<ReturnType<typeof ctx.db.settings.getJoustState>>;
  try {
    [counter, state] = await Promise.all([
      ctx.kol.renaissanceTimes.getBettingCounter(now),
      ctx.db.settings.getJoustState(),
    ]);
  } catch (error) {
    await ctx.discord.alert(
      "checkJoust: could not read the betting counter",
      undefined,
      error,
    );
    return "skip";
  }
  if (counter === null) return "skip";

  const newestJoust = counter.history[0]?.time.toISOString() ?? null;

  if (!state) {
    await ctx.db.settings.setJoustState({
      lastSeenJoustTime: newestJoust,
      oddsAnnouncedFor: counter.odds ? newestJoust : null,
    });
    return "news";
  }

  let news = false;

  const lastSeen = state.lastSeenJoustTime
    ? new Date(state.lastSeenJoustTime).getTime()
    : 0;
  const newRounds = counter.history
    .filter((round) => round.time.getTime() > lastSeen)
    .toReversed();
  for (const round of newRounds) {
    news = true;
    if (now.getTime() - round.time.getTime() > ANNOUNCE_WINDOW) continue;
    await post(ctx, `🏆 ${round.winner} won the joust!`);
  }

  let oddsAnnouncedFor = state.oddsAnnouncedFor;
  if (counter.odds && oddsAnnouncedFor !== newestJoust) {
    await post(ctx, oddsMessage(counter.odds));
    oddsAnnouncedFor = newestJoust;
    news = true;
  }

  if (news) {
    await ctx.db.settings.setJoustState({
      lastSeenJoustTime: newestJoust ?? state.lastSeenJoustTime,
      oddsAnnouncedFor,
    });
  }

  return news ? "news" : "quiet";
}

export function init(ctx: Context) {
  if (!ctx.config.JOUST_CHANNEL_ID) return;

  let retries = 0;
  ctx.scheduler.every(
    "joust",
    () => nextCheck(new Date(), "skip", 0).delay,
    async () => {
      const previousRetries = retries;
      retries = 0;
      const next = nextCheck(
        new Date(),
        await checkJoust(ctx),
        previousRetries,
      );
      retries = next.retries;
      return next.delay;
    },
    { runImmediately: true },
  );
}
