import { JoinClanError, RolloverError } from "kol.js";
import type { DreadStatus } from "kol.js/domains/Dreadsylvania";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute, init } from "./status.ts";

const CDR1 = 2047008362;
const CDR2 = 2047008363;

const getRaid = vi.fn();
const assertNotRollover = vi.fn();
const on = vi.fn();
const alert = vi.fn();
const send = vi.fn();
const channels = new Map<string, unknown>();

const ctx = fakeContext({
  config: { DUNGEON_CHANNEL_ID: "dungeons", DUNGEON_MASTER_ROLE_ID: "dm" },
  kol: { dreadsylvania: { getRaid }, assertNotRollover, on },
  discord: {
    alert,
    guild: { channels: { cache: channels } },
  },
});

const boss = { name: "Boss", status: "predicted", confidence: 0.5 } as const;

function overview(
  remaining: [number, number, number],
  extra: Partial<DreadStatus> = {},
): DreadStatus {
  return {
    forest: { remaining: remaining[0], boss },
    village: { remaining: remaining[1], boss },
    castle: { remaining: remaining[2], boss },
    remainingSkills: 3,
    capacitor: true,
    ...extra,
  };
}

function raids(byClan: Record<number, DreadStatus>) {
  getRaid.mockImplementation(async (clanId: number) => ({
    getOverview: () => byClan[clanId],
  }));
}

beforeEach(() => {
  channels.clear();
  channels.set("dungeons", { isTextBased: () => true, send });
});

describe("/status", () => {
  test("lists every dungeon clan", async () => {
    raids({
      [CDR1]: overview([1000, 900, 800]),
      [CDR2]: overview([500, 500, 500], { capacitor: false }),
    });
    const fake = fakeInteraction();

    await execute(fake.interaction, ctx);

    expect(fake.editReply).toHaveBeenCalledWith({
      content: null,
      embeds: [
        {
          title: "Dread Status",
          description: [
            "**Collaborative Dungeon Running 1**: 1000/900/800 (3 skills left)",
            "**Collaborative Dungeon Running 2**: 500/500/500 (Needs capacitor)",
          ].join("\n"),
        },
      ],
    });
  });

  test("counts no skills left once the castle is cleared", async () => {
    raids({
      [CDR1]: overview([0, 0, 0]),
      [CDR2]: overview([0, 0, 0]),
    });
    const fake = fakeInteraction();

    await execute(fake.interaction, ctx);

    const [{ embeds }] = fake.editReply.mock.calls[0];
    expect(embeds[0].description).toContain("0/0/0 (0 skills left)");
  });

  test("won't run during rollover", async () => {
    assertNotRollover.mockImplementationOnce(() => {
      throw new RolloverError();
    });
    const fake = fakeInteraction();

    await expect(execute(fake.interaction, ctx)).rejects.toThrow(RolloverError);
    expect(fake.deferReply).not.toHaveBeenCalled();
  });

  test("explains when it can't join a clan", async () => {
    getRaid.mockRejectedValue(new JoinClanError("not whitelisted"));
    const fake = fakeInteraction();

    await execute(fake.interaction, ctx);

    expect(alert).toHaveBeenCalledWith(
      "Unable to join clan",
      fake.interaction,
      expect.any(JoinClanError),
    );
    expect(fake.editReply).toHaveBeenCalledWith(
      "I was unable to join that clan: not whitelisted",
    );
  });

  test("alerts on anything else", async () => {
    getRaid.mockRejectedValue(new Error("boom"));
    const fake = fakeInteraction();

    await execute(fake.interaction, ctx);

    expect(alert).toHaveBeenCalledWith(
      "Unknown error",
      fake.interaction,
      expect.any(Error),
    );
    expect(fake.editReply).toHaveBeenCalledWith(
      "I was unable to fetch clan status due to an unexpected error.",
    );
  });
});

describe("status after rollover", () => {
  function rollover() {
    init(ctx);
    const [[event, handler]] = on.mock.calls;
    expect(event).toBe("rollover");
    handler();
  }

  test("posts the status without a ping when nobody is ready", async () => {
    raids({
      [CDR1]: overview([1000, 1000, 1000]),
      [CDR2]: overview([5, 5, 5]),
    });

    rollover();

    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    const [message] = send.mock.calls[0];
    expect(message.content).toBeUndefined();
    expect(message.embeds[0].description).toContain(
      "**Collaborative Dungeon Running 1**: 1000/1000/1000",
    );
  });

  test("pings dungeon masters about clans ready to finish", async () => {
    raids({
      [CDR1]: overview([10, 3, 0], { remainingSkills: 0 }),
      [CDR2]: overview([1000, 1000, 1000]),
    });

    rollover();

    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    const [message] = send.mock.calls[0];
    expect(message.content).toBe(
      "<@&dm>, looks like Collaborative Dungeon Running 1 is ready to rock (and roll).",
    );
    expect(message.allowedMentions).toEqual({ roles: ["dm"] });
  });

  test("names every clan that is ready", async () => {
    raids({
      [CDR1]: overview([0, 0, 0], { remainingSkills: 0 }),
      [CDR2]: overview([0, 0, 0], { remainingSkills: 0 }),
    });

    rollover();

    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls[0][0].content).toBe(
      "<@&dm>, looks like Collaborative Dungeon Running 1 and Collaborative Dungeon Running 2 are ready to rock (and roll).",
    );
  });

  test("alerts when the dungeon channel is missing", async () => {
    raids({
      [CDR1]: overview([1000, 1000, 1000]),
      [CDR2]: overview([1000, 1000, 1000]),
    });
    channels.clear();

    rollover();

    await vi.waitFor(() =>
      expect(alert).toHaveBeenCalledWith("No clan dungeon channel found"),
    );
    expect(send).not.toHaveBeenCalled();
  });

  test("alerts when the status can't be fetched", async () => {
    getRaid.mockRejectedValue(new Error("boom"));

    rollover();

    await vi.waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "Failed to post dread status after rollover",
        undefined,
        expect.any(Error),
      ),
    );
  });
});
