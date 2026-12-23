import { type APIEmbed, MessageFlags } from "discord.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute, init } from "./flowers.ts";

const prices = { red: 1200, white: 30, blue: 45 };

const getPrices = vi.fn();
const findPlayerByDiscordId = vi.fn();
const deleteFlowerAlert = vi.fn();
const upsertFlowerAlert = vi.fn();
const getLatestFlowerPrices = vi.fn();
const createFlowerPrices = vi.fn();
const getTriggeredAlerts = vi.fn();
const fetchUser = vi.fn();
const send = vi.fn();
const every = vi.fn();

const ctx = fakeContext({
  kol: { floralExchange: { getPrices } },
  db: {
    players: { findPlayerByDiscordId },
    flowers: {
      deleteFlowerAlert,
      upsertFlowerAlert,
      getLatestFlowerPrices,
      createFlowerPrices,
      getTriggeredAlerts,
    },
  },
  discord: { users: { fetch: fetchUser } },
  scheduler: { every },
});

async function flowers(subcommand: string, options = {}) {
  const fake = fakeInteraction({ subcommand, options, user: { id: "123" } });
  await execute(fake.interaction, ctx);
  return fake;
}

function priceFields(embed: { toJSON(): APIEmbed }) {
  return embed.toJSON().fields?.map((f) => [f.name, f.value]);
}

beforeEach(() => {
  getPrices.mockResolvedValue(prices);
  getLatestFlowerPrices.mockResolvedValue(null);
  getTriggeredAlerts.mockResolvedValue([]);
  fetchUser.mockResolvedValue({ createDM: async () => ({ send }) });
});

describe("/flowers check", () => {
  test("shows the current prices", async () => {
    const { editReply } = await flowers("check");

    const [{ embeds }] = editReply.mock.calls[0];
    expect(priceFields(embeds[0])).toEqual([
      ["red tulips 🔴", "1,200"],
      ["white tulips ⚪", "30"],
      ["blue tulips 🔵", "45"],
    ]);
  });

  test("apologises when the exchange can't be read", async () => {
    getPrices.mockRejectedValue(new Error("parse failure"));

    const { editReply } = await flowers("check");

    expect(editReply).toHaveBeenCalledWith(
      "Could not read the flower prices. Please try again later.",
    );
    expect(createFlowerPrices).not.toHaveBeenCalled();
  });

  test("records new prices and DMs anyone whose alert they trigger", async () => {
    getTriggeredAlerts.mockResolvedValue([
      { price: 1000, discordId: "456" },
      { price: 900, discordId: null },
    ]);

    await flowers("check");

    expect(createFlowerPrices).toHaveBeenCalledWith(prices);
    expect(getTriggeredAlerts).toHaveBeenCalledWith(prices);
    expect(fetchUser).toHaveBeenCalledTimes(1);
    expect(fetchUser).toHaveBeenCalledWith("456");
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.stringContaining("redeemable for 1000 or higher"),
      }),
    );
  });

  test("keeps alerting when one DM fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    getTriggeredAlerts.mockResolvedValue([
      { price: 1000, discordId: "456" },
      { price: 900, discordId: "789" },
    ]);
    send.mockRejectedValueOnce(new Error("Cannot send messages to this user"));

    const { editReply } = await flowers("check");

    expect(send).toHaveBeenCalledTimes(2);
    expect(editReply).toHaveBeenCalledWith({ embeds: [expect.anything()] });
  });

  test("doesn't record or alert on prices it has already seen", async () => {
    getLatestFlowerPrices.mockResolvedValue({ ...prices });

    await flowers("check");

    expect(createFlowerPrices).not.toHaveBeenCalled();
    expect(getTriggeredAlerts).not.toHaveBeenCalled();
  });
});

describe("/flowers manage", () => {
  test("replies privately", async () => {
    findPlayerByDiscordId.mockResolvedValue(null);

    const { deferReply } = await flowers("manage", { price: 1000 });

    expect(deferReply).toHaveBeenCalledWith({
      flags: [MessageFlags.Ephemeral],
    });
  });

  test("requires a linked account", async () => {
    findPlayerByDiscordId.mockResolvedValue(null);

    const { editReply } = await flowers("manage", { price: 1000 });

    expect(findPlayerByDiscordId).toHaveBeenCalledWith("123");
    expect(editReply).toHaveBeenCalledWith(
      "You need to link your account first.",
    );
    expect(upsertFlowerAlert).not.toHaveBeenCalled();
  });

  test("sets an alert", async () => {
    findPlayerByDiscordId.mockResolvedValue({ playerId: 1197090 });

    const { editReply } = await flowers("manage", { price: 1500 });

    expect(upsertFlowerAlert).toHaveBeenCalledWith(1197090, 1500);
    expect(editReply).toHaveBeenCalledWith(
      "You will be alerted when the price of a tulip is at or above 1,500 Meat.",
    );
  });

  test("removes the alert for a price of 0", async () => {
    findPlayerByDiscordId.mockResolvedValue({ playerId: 1197090 });

    const { editReply } = await flowers("manage", { price: 0 });

    expect(deleteFlowerAlert).toHaveBeenCalledWith(1197090);
    expect(upsertFlowerAlert).not.toHaveBeenCalled();
    expect(editReply).toHaveBeenCalledWith("Removed your price alert.");
  });
});

test("/flowers refuses an unknown subcommand", async () => {
  const { reply } = await flowers("plant");

  expect(reply).toHaveBeenCalledWith(
    expect.objectContaining({ flags: [MessageFlags.Ephemeral] }),
  );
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
