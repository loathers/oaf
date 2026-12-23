import { type Response, Router } from "express";
import { LoathingDate } from "kol.js";
import * as z from "zod";

import type { Database } from "../../../../clients/database/client.ts";
import type { Context } from "../../../../context.ts";
import { DAILY_GLOBALS } from "../../../../features/dailyGlobals.ts";
import type { ApiError } from "../../../../utils/json.ts";

export type IgnoreResponse = { ok: true };

const ignoreParams = z.object({ playerId: z.coerce.number().int() });

export type DailiesResponse = {
  dailies: {
    key: string;
    displayName: string;
    crowdsourced: boolean;
    value: string | null;
    thresholdReached: boolean | null;
    submissionCount: number;
  }[];
};

export type DailySubmissionsResponse = {
  key: string;
  submissions: Awaited<
    ReturnType<Database["dailies"]["getDailySubmissionsForKey"]>
  >;
};

export function dailiesRouter(ctx: Context) {
  const router = Router();

  router.post(
    "/ignore/:playerId",
    async (req, res: Response<IgnoreResponse>) => {
      const { playerId } = ignoreParams.parse(req.params);
      await ctx.db.dailies.setCrowdsourcingIgnored(playerId, true);
      res.json({ ok: true });
    },
  );

  router.delete(
    "/ignore/:playerId",
    async (req, res: Response<IgnoreResponse>) => {
      const { playerId } = ignoreParams.parse(req.params);
      await ctx.db.dailies.setCrowdsourcingIgnored(playerId, false);
      res.json({ ok: true });
    },
  );

  router.get("/", async (_req, res: Response<DailiesResponse>) => {
    const gameday = LoathingDate.gameDayFromRealDate(new Date());
    const [dailies, submissionCounts] = await Promise.all([
      ctx.db.dailies.getDailiesForGameday(gameday),
      ctx.db.dailies.getSubmissionCountsForGameday(gameday),
    ]);
    const dailyByKey = new Map(dailies.map((d) => [d.key, d]));

    res.json({
      dailies: DAILY_GLOBALS.map((k) => {
        const daily = dailyByKey.get(k.key);
        return {
          key: k.key,
          displayName: k.displayName,
          crowdsourced: k.crowdsourced,
          value: daily?.value ?? null,
          thresholdReached: daily?.thresholdReached ?? null,
          submissionCount: submissionCounts.get(k.key) ?? 0,
        };
      }),
    });
  });

  router.get(
    "/:key",
    async (req, res: Response<DailySubmissionsResponse | ApiError>) => {
      const { key } = req.params;
      const entry = DAILY_GLOBALS.find((k) => k.key === key);
      if (!entry?.crowdsourced) {
        res.status(400).json({ error: "Unknown key" });
        return;
      }

      const gameday = LoathingDate.gameDayFromRealDate(new Date());
      const submissions = await ctx.db.dailies.getDailySubmissionsForKey(
        key,
        gameday,
      );
      res.json({ key, submissions });
    },
  );

  return router;
}
