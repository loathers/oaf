import { LoathingDate } from "kol.js";
import { MrStoreUrgency } from "kol.js/domains/MrStore";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./daily.ts";

vi.mock("../../utils/svg.ts", () => ({ renderSvg: vi.fn(async () => null) }));

const send = vi.fn();
const crosspost = vi.fn();
const alert = vi.fn();
const assertNotRollover = vi.fn();
const getBirthdays = vi.fn();
const getCurrentItems = vi.fn();
const getMrStoreItemByName = vi.fn();
const setGlobalsMessage = vi.fn();

const newsletterChannel = { isTextBased: () => true, send };

const ctx = fakeContext({
  config: {
    EXTENDED_TEAM_ROLE_ID: "extended",
    GUILD_ID: "guild",
    NEWSLETTER_CHANNEL_ID: "newsletter",
    RAFFLE_CHANNEL_ID: "raffles",
  },
  discord: {
    alert,
    guilds: {
      fetch: vi.fn().mockResolvedValue({
        channels: {
          cache: {
            get: (id: string) =>
              id === "newsletter" ? newsletterChannel : undefined,
          },
        },
      }),
    },
  },
  kol: {
    assertNotRollover,
    mrStore: { getCurrentItems },
    fetchStatus: vi.fn().mockResolvedValue({ daynumber: 9000 }),
    skeletonOfCrimboPast: { getDailySpecial: async () => null },
  },
  db: {
    players: { getBirthdays },
    mrStore: { getMrStoreItemByName },
    raffles: {
      findRaffle: vi.fn().mockResolvedValue({ messageId: "raffleMessage" }),
    },
    dailies: { getDailiesForGameday: async () => [] },
    settings: { setGlobalsMessage },
  },
});

async function daily(roles = ["extended"]) {
  const fake = fakeInteraction({
    member: { roles: { cache: { has: (id: string) => roles.includes(id) } } },
  });
  await execute(fake.interaction, ctx);
  return fake;
}

function sentContents() {
  return send.mock.calls.map(([message]) => message.content as string);
}

function sentSection(heading: string) {
  return sentContents().find((c) => c.startsWith(`## ${heading}`));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
  send.mockImplementation(async () => ({
    id: `sent${send.mock.calls.length}`,
    channelId: "newsletter",
    crosspost,
  }));
  getBirthdays.mockResolvedValue([]);
  getCurrentItems.mockResolvedValue([]);
  getMrStoreItemByName.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("/daily", () => {
  test("refuses members outside Extended Team", async () => {
    const { reply } = await daily([]);

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "You are not permitted to trigger the newsletter.",
      }),
    );
    expect(send).not.toHaveBeenCalled();
  });

  test("won't post during rollover", async () => {
    assertNotRollover.mockImplementationOnce(() => {
      throw new Error("rollover");
    });

    await expect(daily()).rejects.toThrow("rollover");
    expect(send).not.toHaveBeenCalled();
  });

  test("posts the title, raffle and globals, skipping empty sections", async () => {
    const { editReply } = await daily();

    const [title, raffle, globals] = sentContents();
    expect(sentContents()).toHaveLength(3);
    expect(title).toContain("# The Daily Toot");
    expect(title).toContain(`Today is **${new LoathingDate().toString()}**`);
    expect(raffle).toBe(
      "## Raffle Results \u{1F3B0}\n\nhttps://discord.com/channels/guild/raffles/raffleMessage",
    );
    expect(globals).toContain("## Globals");
    expect(globals).toContain("**Chez Snootée**: _waiting for reports_");
    expect(setGlobalsMessage).toHaveBeenCalledWith(
      "sent3",
      "newsletter",
      LoathingDate.gameDayFromRealDate(new Date()),
    );
    // Everything but the title is crossposted
    expect(crosspost).toHaveBeenCalledTimes(2);
    expect(editReply).toHaveBeenCalledWith("Newsletter posted!");
  });

  test("never pings anyone", async () => {
    await daily();

    for (const [message] of send.mock.calls) {
      expect(message.allowedMentions).toEqual({ users: [] });
    }
  });

  test("lists birthdays grouped by account age", async () => {
    getBirthdays.mockResolvedValue([
      {
        playerName: "gausie",
        playerId: 1197090,
        discordId: "123",
        accountCreationDate: new Date("2010-06-15"),
      },
      {
        playerName: "phreddrickk",
        playerId: 2,
        discordId: "456",
        accountCreationDate: new Date("2024-06-15"),
      },
    ]);

    await daily();

    const birthdays = sentSection("In-Game Birthdays");
    const [, , youngest, oldest] = birthdays?.split("\n") ?? [];
    expect(youngest).toMatch(/^2 years old: .*phreddrickk/);
    expect(oldest).toMatch(/^16 years old: .*gausie.*<@123>/);
  });

  test("warns about Mr. Store items that are leaving", async () => {
    getCurrentItems.mockResolvedValue([
      { name: "staying", urgency: MrStoreUrgency.None },
      { name: "going", urgency: MrStoreUrgency.Soon },
      { name: "gone", urgency: MrStoreUrgency.Today },
    ]);

    await daily();

    expect(sentSection("Mr. Store")).toBe(
      "## Mr. Store \u{1F642}\n\n- **going** is leaving soon\n- **gone** is leaving **today**",
    );
  });

  test("announces the Time-Twitching Tower while it's open", async () => {
    getMrStoreItemByName.mockResolvedValue({
      addedToStore: new Date("2026-01-01"),
      removedFromStore: null,
    });

    await daily();

    expect(sentContents()[0]).toMatch(/Time-Twitching Tower\]\(.*\) is open/);
  });

  test("alerts about a failing section and still posts the rest", async () => {
    getCurrentItems.mockRejectedValue(new Error("boom"));

    const { editReply } = await daily();

    expect(alert).toHaveBeenCalledWith(
      "Mr. Store section failed in newsletter: Error: boom",
    );
    expect(sentSection("Raffle Results")).toBeDefined();
    expect(sentSection("Globals")).toBeDefined();
    expect(editReply).toHaveBeenCalledWith("Newsletter posted!");
  });
});
