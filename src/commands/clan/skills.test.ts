import { JoinClanError, RolloverError } from "kol.js";
import { RaidLogMissingError } from "kol.js/domains/ClanDungeon";
import type { Participation } from "kol.js/domains/Dreadsylvania";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./skills.ts";

const CDR1 = 2047008362;
const CDR2 = 2047008363;

const assertNotRollover = vi.fn();
const getRaid = vi.fn();
const getRaidIds = vi.fn();
const getNameFromId = vi.fn();
const resolve = vi.fn();
const getParsedRaidIds = vi.fn();
const createRaidsWithParticipation = vi.fn();
const getPlayersWithRaidParticipation = vi.fn();
const findPlayerWithRaffleWins = vi.fn();
const alert = vi.fn();

const ctx = fakeContext({
  kol: {
    assertNotRollover,
    dreadsylvania: { getRaid, getRaidIds },
    players: { getNameFromId, resolve },
  },
  db: {
    raids: { getParsedRaidIds, createRaidsWithParticipation },
    players: { getPlayersWithRaidParticipation, findPlayerWithRaffleWins },
  },
  discord: { alert },
});

type Row = { playerId: number; skills: number; kills: number };

const gausie = {
  playerId: 1197090,
  playerName: "gausie",
  discordId: null,
  doneWithSkills: false,
};

function raid(rows: Row[], events: unknown[] = [{ type: "kill" }]) {
  const participation = Object.fromEntries(
    rows.map((row) => [row.playerId, row]),
  );
  return { events, getParticipation: (): Participation => participation };
}

const currentRaids = new Map<number, ReturnType<typeof raid>>();
const oldRaids = new Map<number, ReturnType<typeof raid>>();

function known(players: (typeof gausie)[], participation: Row[] = []) {
  getPlayersWithRaidParticipation.mockResolvedValue({ players, participation });
}

async function skills(player: string | null = null) {
  const fake = fakeInteraction({ options: { player } });
  await execute(fake.interaction, ctx);
  return fake;
}

function owedList(editReply: ReturnType<typeof vi.fn>) {
  const [{ embeds }] = editReply.mock.calls[0] as [
    { embeds: { fields: { value: string }[] }[] },
  ];
  return embeds[0].fields.map((f) => f.value).join("\n");
}

beforeEach(() => {
  currentRaids.clear();
  currentRaids.set(CDR1, raid([]));
  currentRaids.set(CDR2, raid([]));
  oldRaids.clear();
  getRaid.mockImplementation(async (clanId: number, raidId?: number) =>
    raidId === undefined ? currentRaids.get(clanId) : oldRaids.get(raidId),
  );
  getRaidIds.mockResolvedValue([]);
  getParsedRaidIds.mockResolvedValue([]);
  known([]);
});

describe("/skills", () => {
  test("records raids it hasn't seen yet", async () => {
    getParsedRaidIds.mockResolvedValue([100]);
    getRaidIds.mockImplementation(async (clanId: number) =>
      clanId === CDR1 ? [100, 101] : [],
    );
    oldRaids.set(
      101,
      raid([
        { playerId: gausie.playerId, skills: 1, kills: 300 },
        { playerId: 2, skills: 0, kills: 50 },
      ]),
    );
    getNameFromId.mockResolvedValue("newbie");
    known([gausie]);

    await skills();

    expect(getNameFromId).toHaveBeenCalledTimes(1);
    expect(getNameFromId).toHaveBeenCalledWith(2);
    expect(createRaidsWithParticipation).toHaveBeenCalledWith([
      {
        id: 101,
        clanId: CDR1,
        participation: [
          { playerId: 2, playerName: "newbie", skills: 0, kills: 50 },
          {
            playerId: gausie.playerId,
            playerName: "Unknown",
            skills: 1,
            kills: 300,
          },
        ],
      },
    ]);
  });

  test("skips raids whose log won't load", async () => {
    getRaidIds.mockImplementation(async (clanId: number) =>
      clanId === CDR2 ? [200] : [],
    );
    oldRaids.set(200, raid([], []));

    await skills();

    expect(alert).toHaveBeenCalledWith(
      "Discovered raid 200 from clan Collaborative Dungeon Running 2 but couldn't load the log",
    );
    expect(createRaidsWithParticipation).toHaveBeenCalledWith([]);
  });

  test("lists players owed skills across past and current raids, most first", async () => {
    const owedOne = { ...gausie, playerId: 2, playerName: "owedOne" };
    const owedTwo = { ...gausie, playerId: 3, playerName: "owedTwo" };
    const done = {
      ...gausie,
      playerId: 4,
      playerName: "done",
      doneWithSkills: true,
    };
    const paidUp = { ...gausie, playerId: 5, playerName: "paidUp" };
    known(
      [owedOne, owedTwo, done, paidUp],
      [
        { playerId: 2, skills: 0, kills: 350 },
        { playerId: 3, skills: 0, kills: 1000 },
        { playerId: 4, skills: 0, kills: 5000 },
        { playerId: 5, skills: 1, kills: 900 },
      ],
    );
    currentRaids.set(
      CDR1,
      raid([
        { playerId: 2, skills: 0, kills: 100 },
        { playerId: 3, skills: 0, kills: 1000 },
      ]),
    );

    const { editReply } = await skills();
    const list = owedList(editReply);

    expect(list).toMatch(/owedTwo.*: 2 skills\.\n.*owedOne.*: 1 skill\./);
    expect(list).not.toContain("done");
    expect(list).not.toContain("paidUp");
  });

  test("describes a single player", async () => {
    known([gausie], [{ playerId: gausie.playerId, skills: 1, kills: 500 }]);
    currentRaids.set(
      CDR2,
      raid([{ playerId: gausie.playerId, skills: 1, kills: 200 }]),
    );
    resolve.mockResolvedValue({ id: gausie.playerId, name: "gausie" });
    findPlayerWithRaffleWins.mockResolvedValue(gausie);

    const { editReply } = await skills("gausie");

    expect(editReply).toHaveBeenCalledWith(
      "gausie is currently not yet done with skills. They have performed 700 kills and received 2 skills in ASS Dread instances.",
    );
  });

  test("describes a single player who is done", async () => {
    resolve.mockResolvedValue({ id: gausie.playerId, name: "gausie" });
    findPlayerWithRaffleWins.mockResolvedValue({
      ...gausie,
      doneWithSkills: true,
    });

    const { editReply } = await skills("gausie");

    expect(editReply).toHaveBeenCalledWith(
      "gausie is currently done with skills. They have performed 0 kills and received 0 skills in ASS Dread instances.",
    );
  });

  test("says when it has never seen the player", async () => {
    resolve.mockResolvedValue({ id: 2, name: "stranger" });
    findPlayerWithRaffleWins.mockResolvedValue(null);

    const { editReply } = await skills("stranger");

    expect(editReply).toHaveBeenCalledWith(
      "We have no data on skills for player matching stranger!",
    );
  });

  test("passes on problems identifying the player", async () => {
    const { editReply } = await skills("f@rt");

    expect(editReply).toHaveBeenCalledWith(
      expect.stringContaining("you know that isn't a player"),
    );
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
    getRaidIds.mockRejectedValue(new JoinClanError("not whitelisted"));

    const { editReply } = await skills();

    expect(editReply).toHaveBeenCalledWith(
      "I was unable to join that clan: not whitelisted",
    );
  });

  test("explains when the raid log is missing", async () => {
    getRaidIds.mockRejectedValue(new RaidLogMissingError());

    const { editReply } = await skills();

    expect(editReply).toHaveBeenCalledWith(
      "I couldn't see raid logs in that clan for some reason",
    );
  });

  test("alerts on anything else", async () => {
    getParsedRaidIds.mockRejectedValue(new Error("boom"));

    const { editReply } = await skills();

    expect(alert).toHaveBeenCalledWith(
      "Unknown error",
      expect.anything(),
      expect.any(Error),
    );
    expect(editReply).toHaveBeenCalledWith(
      "I was unable to fetch skill status, sorry. I might be stuck in a clan, or I might be unable to log in.",
    );
  });
});
