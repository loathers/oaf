import {
  type APIComponentInContainer,
  type APIContainerComponent,
  ComponentType,
  type ContainerBuilder,
  MessageFlags,
} from "discord.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { renderSvg } from "../utils/svg.ts";
import { fakeContext } from "../utils/testing.ts";
import { postRaffleOnRollover } from "./raffle.ts";

vi.mock("../utils/svg.ts", () => ({ renderSvg: vi.fn() }));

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

function sentMessage() {
  expect(send).toHaveBeenCalledTimes(1);
  return send.mock.calls[0][0] as {
    components: ContainerBuilder[];
    files: { name: string }[];
    flags: number;
    allowedMentions: { users: string[] };
  };
}

function sentComponents(): APIComponentInContainer[] {
  const [container] = sentMessage().components;
  return (container.toJSON() as APIContainerComponent).components;
}

function textOf(component: APIComponentInContainer) {
  if (component.type === ComponentType.TextDisplay) return component.content;
  if (component.type === ComponentType.Section) {
    return component.components.map((t) => t.content).join("\n");
  }
  return null;
}

function prizeHeadings() {
  return sentComponents()
    .map(textOf)
    .filter((t) => t?.startsWith("## "))
    .map((t) => t?.split("\n")[0]);
}

beforeEach(() => {
  vi.mocked(renderSvg).mockRejectedValue(new Error("No browser in tests"));
  findItemById.mockImplementation((id: number) =>
    id in items
      ? {
          ...items[id],
          getDescription: async () => `${items[id].name} description`,
          getImagePath: () => `/itemimages/${id}.gif`,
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

describe("postRaffleOnRollover", () => {
  test("returns the existing post rather than posting again", async () => {
    findRaffle.mockResolvedValue({ messageId: "message" });

    const result = await postRaffleOnRollover(ctx);

    expect(result).toEqual({ channelId: "raffles", id: "message" });
    expect(getRaffle).not.toHaveBeenCalled();
  });

  test("announces yesterday's winners and today's prizes", async () => {
    const result = await postRaffleOnRollover(ctx);

    expect(result).toEqual({ channelId: "raffles", id: "message" });
    const { flags, allowedMentions } = sentMessage();
    expect(flags).toBe(MessageFlags.IsComponentsV2);
    const lines = textOf(sentComponents()[0])?.split("\n") ?? [];
    expect(lines[0]).toBe("# Raffle Winners");
    expect(lines[2]).toMatch(
      /^🥇 - \*\*\[Mr\. Accessory\]\(https:\/\/wiki\.example\)\*\* won by .*gausie \(#1197090\).* <@456> \(with 1,500 tickets\)$/,
    );
    expect(lines[3]).toMatch(
      /^🥈 - \*\*Unknown item \(#3\)\*\* won by .*other \(#2\).*\(with 1,500 tickets\)$/,
    );
    expect(prizeHeadings()).toEqual([
      "## Today's First Prize: [Mr. Accessory](https://wiki.example)",
      "## Today's Second Prize: [Uncle Greenspan's Bathroom Finance Guide](https://wiki.example)",
    ]);
    expect(allowedMentions).toEqual({ users: ["456"] });
  });

  test("shows each prize's description beside its picture", async () => {
    await postRaffleOnRollover(ctx);

    const first = sentComponents().find(
      (c) => c.type === ComponentType.Section,
    );
    expect(first).toMatchObject({
      components: [
        { content: expect.stringContaining("Mr. Accessory description") },
      ],
      accessory: {
        type: ComponentType.Thumbnail,
        media: { url: expect.stringContaining("/itemimages/1.gif") },
      },
    });
  });

  test("shows prize pictures at their own size, padded out", async () => {
    vi.mocked(renderSvg).mockResolvedValue(Buffer.from("png"));

    await postRaffleOnRollover(ctx);

    const thumbnails = sentComponents().flatMap((c) =>
      c.type === ComponentType.Section ? [c.accessory] : [],
    );
    expect(thumbnails).toMatchObject([
      { media: { url: "attachment://prize-1.png" } },
      { media: { url: "attachment://prize-2.png" } },
    ]);
    expect(sentMessage().files.map((f) => f.name)).toEqual([
      "prize-1.png",
      "prize-2.png",
    ]);
    expect(vi.mocked(renderSvg).mock.calls[0][0]).toContain(
      'width="30" height="30"',
    );
  });

  test("only pings winners who have the listener role", async () => {
    fetchRole.mockResolvedValue({ members: new Map() });

    await postRaffleOnRollover(ctx);

    expect(fetchRole).toHaveBeenCalledWith("listener");
    expect(sentMessage().allowedMentions).toEqual({ users: [] });
  });

  test("records today's prizes and yesterday's winners", async () => {
    await postRaffleOnRollover(ctx);

    expect(createRaffle).toHaveBeenCalledWith({
      gameday: 9000,
      firstPrize: 1,
      secondPrize: 2,
      messageId: "message",
    });
    expect(createRaffleWin).toHaveBeenCalledTimes(2);
    expect(createRaffleWin).toHaveBeenCalledWith({
      gameday: 8999,
      firstPrize: 1,
      secondPrize: 3,
      playerId: 2,
      playerName: "other",
      tickets: 1500,
      place: 2,
    });
  });

  test("anticipates prizes that haven't been drawn yet without recording them", async () => {
    getRaffle.mockResolvedValue({
      ...raffle,
      today: { first: null, second: null },
    });

    await postRaffleOnRollover(ctx);

    expect(prizeHeadings()).toEqual(["## First Prize: Rollover anticipation!"]);
    expect(sentComponents()).toContainEqual(
      expect.objectContaining({ type: ComponentType.MediaGallery }),
    );
    expect(createRaffle).not.toHaveBeenCalled();
    expect(createRaffleWin).not.toHaveBeenCalled();
  });

  test("names prizes it doesn't know by id", async () => {
    getRaffle.mockResolvedValue({ ...raffle, today: { first: 3, second: 4 } });

    await postRaffleOnRollover(ctx);

    expect(prizeHeadings()).toEqual([
      "## Today's First Prize: Unknown item (#3)",
      "## Today's Second Prize: Unknown item (#4)",
    ]);
  });

  test("alerts when the raffle channel is missing", async () => {
    getChannel.mockReturnValue(undefined);

    const result = await postRaffleOnRollover(ctx);

    expect(result).toBeNull();
    expect(alert).toHaveBeenCalledWith(
      "Raffle channel not found or not text-based",
    );
    expect(createRaffle).not.toHaveBeenCalled();
  });
});
