import type { Context } from "../context.ts";

/**
 * Seasons run two months from rollover (03:30 UTC) on the 1st. Working back
 * from the end date means a season we only manage to record late still gets
 * its real start date.
 */
function seasonStart(endsAt: Date | undefined) {
  if (!endsAt || Number.isNaN(endsAt.getTime())) return new Date();
  const start = new Date(endsAt);
  start.setUTCMonth(start.getUTCMonth() - 2);
  start.setUTCHours(3, 30, 0, 0);
  return start;
}

export function init(ctx: Context) {
  ctx.kol.on("rollover", () => {
    void (async () => {
      try {
        const { seasonNumber, seasonName, endsAt } =
          await ctx.kol.pvp.getCurrentSeason();

        const latestSeason = await ctx.db.pvp.getLatestPvpSeason();
        if (latestSeason?.seasonNumber === seasonNumber) return;

        await ctx.db.pvp.upsertPvpSeason({
          seasonNumber,
          seasonName,
          startDate: seasonStart(endsAt),
        });
      } catch (error) {
        await ctx.discord.alert("Failed to sync PvP season", undefined, error);
      }
    })();
  });
}
