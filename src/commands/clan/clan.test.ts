import type { APIEmbed, AutocompleteInteraction } from "discord.js";
import { JoinClanError } from "kol.js";
import { RaidLogMissingError } from "kol.js/domains/ClanDungeon";
import type { DetailedDreadStatus } from "kol.js/domains/Dreadsylvania";
import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { autocomplete, execute } from "./clan.ts";

const getRaid = vi.fn();
const alert = vi.fn();

const ctx = fakeContext({
  kol: { dreadsylvania: { getRaid } },
  discord: { alert },
});

const freshStatus: DetailedDreadStatus = {
  overview: {
    forest: {
      remaining: 1000,
      boss: {
        name: "Great Wolf of the Air",
        status: "predicted",
        confidence: 0.6,
      },
    },
    village: {
      remaining: 1000,
      boss: { name: "Mayor Ghost", status: "predicted", confidence: 0.5 },
    },
    castle: {
      remaining: 1000,
      boss: { name: "Count Drunkula", status: "predicted", confidence: 0.75 },
    },
    remainingSkills: 3,
    capacitor: false,
  },
  forest: {
    attic: false,
    watchtower: false,
    auditor: false,
    musicbox: false,
    kiwi: false,
    amber: false,
  },
  village: { schoolhouse: false, suite: false, hanging: false },
  castle: { lab: false, roast: false, banana: false, agaricus: false },
};

function raidWith(status: DetailedDreadStatus) {
  getRaid.mockResolvedValue({ getDetailedStatus: () => status });
}

async function clan(name: string) {
  const fake = fakeInteraction({ options: { clan: name } });
  await execute(fake.interaction, ctx);
  return fake;
}

function embedFrom(editReply: ReturnType<typeof vi.fn>): APIEmbed {
  const [{ embeds }] = editReply.mock.calls[0] as [
    { embeds: { toJSON(): APIEmbed }[] },
  ];
  return embeds[0].toJSON();
}

function zone(embed: APIEmbed, name: string) {
  return embed.fields?.find((f) => f.name.includes(name));
}

describe("/clan", () => {
  test("refuses a clan it doesn't run", async () => {
    const { reply, deferReply } = await clan("Bonus Adventures from Hell");

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({ content: "Clan not recognised." }),
    );
    expect(deferReply).not.toHaveBeenCalled();
  });

  test("looks a clan up by synonym", async () => {
    raidWith(freshStatus);

    const { editReply } = await clan("CDR2");

    expect(getRaid).toHaveBeenCalledWith(2047008363);
    expect(embedFrom(editReply).title).toBe(
      "Status update for Collaborative Dungeon Running 2",
    );
  });

  test("describes a fresh instance", async () => {
    raidWith(freshStatus);

    const { editReply } = await clan("cdr1");
    const embed = embedFrom(editReply);

    expect(embed.description).toBe("Kills remaining: 1000/1000/1000");
    expect(zone(embed, "Forest")?.name).toContain(
      "Great Wolf of the Air (60% chance)",
    );
    expect(zone(embed, "Forest")?.value).toContain(
      "Cabin attic needs unlocking.",
    );
    expect(zone(embed, "Village")?.value).toContain("Hanging available.");
    expect(zone(embed, "Castle")?.value).toContain("Lab needs unlocking.");
  });

  test("describes a partly done instance", async () => {
    raidWith({
      overview: {
        ...freshStatus.overview,
        forest: {
          remaining: 0,
          boss: {
            name: "Great Wolf of the Air",
            status: "defeated",
            confidence: 1,
          },
        },
        castle: { ...freshStatus.overview.castle, remaining: 400 },
        capacitor: true,
        remainingSkills: 2,
      },
      forest: freshStatus.forest,
      village: { schoolhouse: true, suite: false, hanging: true },
      castle: { lab: true, roast: true, banana: false, agaricus: false },
    });

    const { editReply } = await clan("cdr1");
    const embed = embedFrom(editReply);

    expect(embed.description).toBe("Kills remaining: 0/1000/400");
    expect(zone(embed, "Forest")?.name).toContain("~~Great Wolf of the Air~~");
    expect(zone(embed, "Forest")?.value).toBe("~~Forest fully cleared.~~");
    expect(zone(embed, "Village")?.value).toContain(
      "Schoolhouse is open, go get your pencils!",
    );
    expect(zone(embed, "Village")?.value).toContain("~~Hanging complete.~~");
    expect(zone(embed, "Castle")?.value).toContain("2 skills available.");
    expect(zone(embed, "Castle")?.value).toContain(
      "~~Dreadful roast claimed.~~",
    );
  });

  test("asks for the capacitor once the lab is open", async () => {
    raidWith({
      ...freshStatus,
      castle: { ...freshStatus.castle, lab: true },
    });

    const { editReply } = await clan("cdr1");

    expect(zone(embedFrom(editReply), "Castle")?.value).toContain(
      "Machine needs repairing (with skull capacitor).",
    );
  });

  test("explains when it can't join the clan", async () => {
    getRaid.mockRejectedValue(new JoinClanError("not whitelisted"));

    const { editReply } = await clan("cdr1");

    expect(alert).toHaveBeenCalledWith(
      "Unable to join clan",
      expect.anything(),
      expect.any(JoinClanError),
    );
    expect(editReply).toHaveBeenCalledWith(
      "I was unable to join that clan: not whitelisted",
    );
  });

  test("explains when the raid log is missing", async () => {
    getRaid.mockRejectedValue(new RaidLogMissingError());

    const { editReply } = await clan("cdr1");

    expect(editReply).toHaveBeenCalledWith(
      "I couldn't see raid logs in that clan for some reason",
    );
  });

  test("alerts on anything else", async () => {
    getRaid.mockRejectedValue(new Error("boom"));

    const { editReply } = await clan("cdr1");

    expect(alert).toHaveBeenCalledWith(
      "Unknown error",
      expect.anything(),
      expect.any(Error),
    );
    expect(editReply).toHaveBeenCalledWith(
      expect.stringContaining("I was unable to fetch clan status"),
    );
  });
});

describe("/clan autocomplete", () => {
  test("matches on names and synonyms", async () => {
    const { interaction, respond } = fakeInteraction<AutocompleteInteraction>({
      focused: "2",
    });

    await autocomplete(interaction);

    expect(respond).toHaveBeenCalledWith([
      {
        name: "Collaborative Dungeon Running 2",
        value: "Collaborative Dungeon Running 2",
      },
    ]);
  });
});
