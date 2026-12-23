import type { APIEmbed, AutocompleteInteraction } from "discord.js";
import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { autocomplete, execute } from "./leaderboard.ts";

const getLeaderboard = vi.fn();

const ctx = fakeContext({ kol: { leaderboard: { getLeaderboard } } });

async function leaderboard(input: string) {
  const fake = fakeInteraction({ options: { leaderboard: input } });
  await execute(fake.interaction, ctx);
  return fake;
}

function embedFrom(editReply: ReturnType<typeof vi.fn>): APIEmbed {
  const [{ embeds }] = editReply.mock.calls[0] as [
    { embeds: { toJSON(): APIEmbed }[] },
  ];
  return embeds[0].toJSON();
}

function run(playerName: string, days: string, turns: string) {
  return { playerName, playerId: 1, days, turns };
}

describe("/leaderboard", () => {
  test.each([
    ["Community Service", 26],
    ["hccs", 26],
    ["Avatar of Boris!", 12],
    ["sea", 58],
    ["sea1", 57],
    ["meatpath", 59],
    ["amw", 59],
    ["thrifty", 60],
    ["bvr", 61],
    ["Blue vs. Red", 61],
    ["14", 14],
    ["2020", 993],
  ])("looks up %s as board %i", async (input, board) => {
    getLeaderboard.mockResolvedValue(null);

    await leaderboard(input);

    expect(getLeaderboard).toHaveBeenCalledWith(board);
  });

  test("refuses boards KoL doesn't know", async () => {
    getLeaderboard.mockResolvedValue(null);

    const { editReply } = await leaderboard("nonsense");

    expect(editReply).toHaveBeenCalledWith(
      "I don't think that's a real leaderboard, sorry.",
    );
  });

  test("refuses the weird leaderboards page KoL serves for unknown ids", async () => {
    getLeaderboard.mockResolvedValue({
      name: "Weird Leaderboards",
      boards: [],
    });

    const { editReply } = await leaderboard("1999");

    expect(editReply).toHaveBeenCalledWith(
      "I don't think that's a real leaderboard, sorry.",
    );
  });

  test("says when a leaderboard has no subboards", async () => {
    getLeaderboard.mockResolvedValue({ name: "Grey Goo", boards: [] });

    const { editReply } = await leaderboard("goo");
    const embed = embedFrom(editReply);

    expect(embed.title).toBe("Grey Goo");
    expect(embed.description).toBe(
      "I wasn't able to understand this leaderboard, sorry.",
    );
  });

  test("lists runs under their commendation", async () => {
    getLeaderboard.mockResolvedValue({
      name: "Grey Goo",
      boards: [
        {
          name: "Normal",
          updated: null,
          runs: [
            run("gausie", "1", "100"),
            run("phillammon", "", "120"),
            run("worthawholebean", "2", "300"),
          ],
        },
        { name: "", updated: null, runs: [] },
      ],
    });

    const { editReply } = await leaderboard("goo");
    const [normal, empty] = embedFrom(editReply).fields ?? [];

    expect(normal).toMatchObject({ name: "Normal", inline: true });
    expect(normal.value.split("\n")).toEqual([
      "🥇 Gold Star 🥇",
      "gausie - 1/100",
      "🥈 Silver Moons 🥈",
      "phillammon - 120",
      "worthawholebean - 2/300",
    ]);
    expect(empty).toMatchObject({ name: "...", value: "No runs yet!" });
  });

  test("adds bronze buttons after the first dozen runs and notes the update time", async () => {
    const runs = Array.from({ length: 13 }, (_, i) => run(`p${i}`, "1", "1"));
    getLeaderboard.mockResolvedValue({
      name: "Grey Goo",
      boards: [
        { name: "Normal", updated: new Date("2026-01-01T00:00:00Z"), runs },
      ],
    });

    const { editReply } = await leaderboard("goo");
    const lines = embedFrom(editReply).fields?.[0].value.split("\n") ?? [];

    expect(lines[0]).toBe("Last updated <t:1767225600:R>");
    expect(lines.indexOf("🥉 Bronze Buttons 🥉")).toBe(
      lines.indexOf("p11 - 1/1") + 1,
    );
  });
});

describe("/leaderboard autocomplete", () => {
  test("offers each matching board once", async () => {
    const fake = fakeInteraction<AutocompleteInteraction>({ focused: "boris" });

    await autocomplete(fake.interaction);

    expect(fake.respond).toHaveBeenCalledWith([
      { name: "Avatar of Boris", value: "12", match: "Avatar of Boris" },
    ]);
  });
});
