import { expect, test, vi } from "vitest";

import { fakeContext } from "../utils/testing.ts";
import { init } from "./flowerAlerts.ts";

const prices = { red: 1200, white: 30, blue: 45 };

const getPrices = vi.fn(async () => prices);
const createFlowerPrices = vi.fn();
const every = vi.fn();

const ctx = fakeContext({
  kol: { floralExchange: { getPrices } },
  db: {
    flowers: {
      getLatestFlowerPrices: vi.fn(async () => undefined),
      createFlowerPrices,
      getTriggeredAlerts: vi.fn(async () => []),
    },
  },
  scheduler: { every },
});

test("checks prices every minute outside rollover", async () => {
  init(ctx);

  expect(every).toHaveBeenCalledWith(
    "flower prices",
    60_000,
    expect.any(Function),
    { skipDuringRollover: true },
  );

  await every.mock.calls[0][2]();

  expect(getPrices).toHaveBeenCalled();
  expect(createFlowerPrices).toHaveBeenCalledWith(prices);
});
