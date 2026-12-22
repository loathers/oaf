import { startOfYear, sub } from "date-fns";
import { type Response, Router } from "express";
import { StatusCodes } from "http-status-codes";

import {
  getFlowerPriceHistory,
  getFlowerPriceHistoryBucketed,
} from "../../../../clients/database/flowers.js";
import type { ApiError } from "../../../../utils/json.js";
import { RANGES, type Range } from "../types.js";

export const pricesRouter = Router();

type OHLC = { open: number; high: number; low: number; close: number };

export type PricesResponse = {
  prices: {
    createdAt: Date;
    red: number | OHLC;
    white: number | OHLC;
    blue: number | OHLC;
  }[];
};

pricesRouter.get("/", async (req, res: Response<PricesResponse | ApiError>) => {
  const range = typeof req.query.range === "string" ? req.query.range : "1D";
  const config = RANGES[range as Range] ?? RANGES["1D"];
  const since =
    config.duration === "YTD"
      ? startOfYear(new Date())
      : sub(new Date(), config.duration);

  try {
    const prices = config.bucket
      ? (await getFlowerPriceHistoryBucketed(since, config.bucket)).map(
          (row) => ({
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
          }),
        )
      : await getFlowerPriceHistory(since);

    res.set("Cache-Control", "public, max-age=60").json({ prices });
  } catch (e) {
    if (e instanceof Error) {
      return void res
        .status(StatusCodes.INTERNAL_SERVER_ERROR)
        .json({ error: e.message });
    }
    throw e;
  }
});
