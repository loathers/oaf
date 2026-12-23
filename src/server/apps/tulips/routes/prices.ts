import { startOfYear, sub } from "date-fns";
import { type Response, Router } from "express";
import * as z from "zod";
import type { Context } from "../../../../context.ts";
import { RANGES, type Range } from "../types.ts";

const querySchema = z.object({
  range: z.enum(Object.keys(RANGES) as [Range, ...Range[]]).catch("1D"),
});

type OHLC = { open: number; high: number; low: number; close: number };

export type PricesResponse = {
  prices: {
    createdAt: Date;
    red: number | OHLC;
    white: number | OHLC;
    blue: number | OHLC;
  }[];
};

export function pricesRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (req, res: Response<PricesResponse>) => {
    const { range } = querySchema.parse(req.query);
    const config = RANGES[range];
    const since =
      config.duration === "YTD"
        ? startOfYear(new Date())
        : sub(new Date(), config.duration);

    const prices = config.bucket
      ? (
          await ctx.db.flowers.getFlowerPriceHistoryBucketed(
            since,
            config.bucket,
          )
        ).map((row) => ({
          createdAt: row.createdAt,
          red: {
            open: row.redOpen,
            high: row.redHigh,
            low: row.redLow,
            close: row.red,
          },
          white: {
            open: row.whiteOpen,
            high: row.whiteHigh,
            low: row.whiteLow,
            close: row.white,
          },
          blue: {
            open: row.blueOpen,
            high: row.blueHigh,
            low: row.blueLow,
            close: row.blue,
          },
        }))
      : await ctx.db.flowers.getFlowerPriceHistory(since);

    res.set("Cache-Control", "public, max-age=60").json({ prices });
  });

  return router;
}
