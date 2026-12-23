import { MessageFlags } from "discord.js";
import { RolloverError } from "kol.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./raffle.ts";

vi.mock("../../utils/svg.ts", () => ({
  renderSvg: vi.fn().mockRejectedValue(new Error("No browser in tests")),
}));

const items: Record<number, { name: string }> = {
  1: { name: "Mr. Accessory" },
  2: { name: "Uncle Greenspan's Bathroom Finance Guide" },
};

const assertNotRollover = vi.fn();
const fetchStatus = vi.fn();
const getRaffle = vi.fn();
const findRaffle = vi.fn();
const createRaffle = vi.fn();
const createRaffleWin = vi.fn();
const getPlayersByIdsWithDiscord = vi.fn();
const findItemById = vi.fn();
const getWikiLink = vi.fn(() => "https://wiki.example");
const alert = vi.fn();
const send = vi.fn();
const getChannel = vi.fn();
const fetchRole = vi.fn();
const fetchGuild = vi.fn();

const ctx = fakeContext({
  config: {
    GUILD_ID: "guild",
    RAFFLE_CHANNEL_ID: "raffles",
    LISTENER_ROLE_ID: "listener",
  },
  kol: { assertNotRollover, fetchStatus, raffle: { getRaffle } },
  db: {
    raffles: { findRaffle, createRaffle, createRaffleWin },
    players: { getPlayersByIdsWithDiscord },
  },
  dol: { findItemById, getWikiLink },
  discord: {
    alert,
    guild: { roles: { fetch: fetchRole } },
    guilds: { fetch: fetchGuild },
  },
});

function winner(id: number, name: string, place: number, item: number) {
  return { player: { id, name }, item, tickets: 1500, place };
}

const raffle = {
  gameday: 9000,
  today: { first: 1, second: 2 },
  yesterday: [winner(1197090, "gausie", 1, 1), winner(2, "other", 2, 3)],
};

async function raffleCommand() {
  const fake = fakeInteraction();
  await execute(fake.interaction, ctx);
  return fake;
}

beforeEach(() => {
  findItemById.mockImplementation((id: number) =>
    id in items
      ? {
          ...items[id],
          getDescription: async () => "…",
          getImagePath: () => "/itemimages/item.gif",
        }
      : undefined,
  );
  fetchGuild.mockResolvedValue({ channels: { cache: { get: getChannel } } });
  fetchStatus.mockResolvedValue({ daynumber: "9000" });
  findRaffle.mockResolvedValue(null);
  getRaffle.mockResolvedValue(raffle);
  getPlayersByIdsWithDiscord.mockResolvedValue([
    { playerId: 1197090, playerName: "gausie", discordId: "456" },
  ]);
  getChannel.mockReturnValue({ isTextBased: () => true, send });
  send.mockResolvedValue({ channelId: "raffles", id: "message" });
  fetchRole.mockResolvedValue({ members: new Map([["456", {}]]) });
});

describe("/raffle", () => {
  test("refuses during rollover", async () => {
    assertNotRollover.mockImplementationOnce(() => {
      throw new RolloverError();
    });

    await expect(raffleCommand()).rejects.toThrow(RolloverError);
    expect(send).not.toHaveBeenCalled();
  });

  test("links to today's post", async () => {
    findRaffle.mockResolvedValue({ messageId: "message" });

    const { deferReply, editReply } = await raffleCommand();

    expect(findRaffle).toHaveBeenCalledWith(9000);
    expect(deferReply).toHaveBeenCalledWith({
      flags: [MessageFlags.Ephemeral],
    });
    expect(editReply).toHaveBeenCalledWith(
      "Results were posted here https://discord.com/channels/guild/raffles/message",
    );
    expect(send).not.toHaveBeenCalled();
  });

  test("posts the results itself if the rollover post is missing", async () => {
    const { editReply } = await raffleCommand();

    expect(editReply).toHaveBeenCalledWith(
      "Hey, thanks! Rollover post was missing so I'll post it now",
    );
    expect(send).toHaveBeenCalledTimes(1);
  });

  test("doesn't post before today's prizes are drawn", async () => {
    getRaffle.mockResolvedValue({
      ...raffle,
      today: { first: null, second: null },
    });

    const { editReply } = await raffleCommand();

    expect(editReply).toHaveBeenCalledWith(
      "Today's prizes haven't been drawn yet. Try again in a bit!",
    );
    expect(send).not.toHaveBeenCalled();
  });
});
