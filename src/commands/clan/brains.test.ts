import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./brains.ts";

const assertNotRollover = vi.fn();
const fetch = vi.fn();
const getPlayersEligibleForBrains = vi.fn();
const batchUpdatePlayerNames = vi.fn();

const ctx = fakeContext({
  kol: { assertNotRollover, players: { fetch } },
  db: { players: { getPlayersEligibleForBrains, batchUpdatePlayerNames } },
});

type Profile = { name: string; level: number; kolClass: string };

function players(profiles: Record<number, Profile | null>) {
  getPlayersEligibleForBrains.mockResolvedValue(
    Object.entries(profiles).map(([id, profile]) => ({
      playerId: Number(id),
      playerName: profile?.name ?? "gone",
      discordId: null,
    })),
  );
  fetch.mockImplementation(async (id: number) => profiles[id]);
}

async function brains() {
  const fake = fakeInteraction();
  await execute(fake.interaction, ctx);
  const [{ embeds }] = fake.editReply.mock.calls[0] as [
    { embeds: { fields: { name: string; value: string }[] }[] },
  ];
  return Object.fromEntries(
    embeds[0].fields.map((f) => [f.name.replace(/[*_]/g, ""), f.value]),
  );
}

describe("/brains", () => {
  test("groups eligible players by class", async () => {
    players({
      1: { name: "clubby", level: 20, kolClass: "Seal Clubber" },
      2: { name: "saucy", level: 15, kolClass: "Sauceror" },
      3: { name: "tiny", level: 14, kolClass: "Sauceror" },
      4: { name: "boris", level: 30, kolClass: "Avatar of Boris" },
      5: null,
    });

    const byClass = await brains();

    expect(byClass["Seal Clubber"]).toContain("clubby (#1)");
    expect(byClass.Sauceror).toContain("saucy (#2)");
    expect(byClass.Sauceror).not.toContain("tiny");
    expect(Object.values(byClass).join()).not.toContain("boris");
    expect(byClass["Disco Bandit"]).toBe("None available.");
  });

  test("lists each class's players by name", async () => {
    players({
      1: { name: "zed", level: 20, kolClass: "Turtle Tamer" },
      2: { name: "Alice", level: 20, kolClass: "Turtle Tamer" },
      3: { name: "bob", level: 20, kolClass: "Turtle Tamer" },
    });

    const byClass = await brains();

    expect(byClass["Turtle Tamer"].match(/\w+(?= \(#)/g)).toEqual([
      "Alice",
      "bob",
      "zed",
    ]);
  });

  test("records players' new names", async () => {
    getPlayersEligibleForBrains.mockResolvedValue([
      { playerId: 1, playerName: "original", discordId: null },
    ]);
    fetch.mockResolvedValue({
      name: "renamed",
      level: 1,
      kolClass: "Pastamancer",
    });

    await brains();

    expect(batchUpdatePlayerNames).toHaveBeenCalledWith([
      { playerId: 1, name: "renamed" },
    ]);
  });

  test("cuts off a class list before Discord's field limit", async () => {
    players(
      Object.fromEntries(
        Array.from({ length: 50 }, (_, i) => [
          i + 1,
          { name: `clubber${i + 1}`, level: 20, kolClass: "Seal Clubber" },
        ]),
      ),
    );

    const byClass = await brains();

    expect(byClass["Seal Clubber"].length).toBeLessThanOrEqual(1024);
    expect(byClass["Seal Clubber"]).toMatch(/\.\.\.$/);
  });
});
