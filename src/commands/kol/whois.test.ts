import type { APIEmbed } from "discord.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./whois.ts";

const profile = {
  id: 1197090,
  name: "gausie",
  level: 30,
  kolClass: "Seal Clubber",
  ascensions: 1234,
  goldStars: 2,
  silverMoons: 0,
  bronzeButtons: 1,
  favoriteFood: "pizza",
  favoriteBooze: null,
  lastLogin: null,
  createdDate: new Date("2010-01-01T00:00:00Z"),
  hasDisplayCase: true,
  avatar: "https://example.com/avatar.gif",
  nameEffect: null,
  isOnline: vi.fn(async () => false),
};

const resolve = vi.fn();
const findPlayerWithRaffleWins = vi.fn();
const upsertPlayerInfo = vi.fn();
const greenboxInfo = vi.fn();
const snapshotInfo = vi.fn();
const alert = vi.fn();

const ctx = fakeContext({
  kol: { players: { resolve } },
  db: { players: { findPlayerWithRaffleWins, upsertPlayerInfo } },
  greenbox: { getInfo: greenboxInfo },
  snapshot: { getInfo: snapshotInfo },
  discord: { alert },
});

function resolvesTo(fetched: Partial<typeof profile> | null) {
  resolve.mockResolvedValue({
    id: profile.id,
    name: profile.name,
    fetch: async () => (fetched ? { ...profile, ...fetched } : null),
  });
}

async function whois(player: string) {
  const fake = fakeInteraction({ options: { player } });
  await execute(fake.interaction, ctx);
  return fake;
}

function embedFrom(editReply: ReturnType<typeof vi.fn>): APIEmbed {
  const [{ embeds }] = editReply.mock.calls[0] as [
    { embeds: { toJSON(): APIEmbed }[] },
  ];
  return embeds[0].toJSON();
}

function field(embed: APIEmbed, name: string) {
  return embed.fields?.find((f) => f.name === name)?.value;
}

beforeEach(() => {
  findPlayerWithRaffleWins.mockResolvedValue(null);
  greenboxInfo.mockResolvedValue(null);
  snapshotInfo.mockResolvedValue(null);
});

describe("/whois", () => {
  test("rejects input that can't be a player", async () => {
    const { editReply } = await whois("f@rt");

    expect(editReply).toHaveBeenCalledWith(
      expect.stringContaining("you know that isn't a player"),
    );
    expect(resolve).not.toHaveBeenCalled();
  });

  test("says when KoL doesn't know the player", async () => {
    resolve.mockResolvedValue(null);

    const { editReply } = await whois("nobody");

    expect(editReply).toHaveBeenCalledWith(
      "According to KoL, player nobody does not exist.",
    );
  });

  test("says when the profile can't be fetched", async () => {
    resolvesTo(null);

    const { editReply } = await whois("gausie");

    expect(editReply).toHaveBeenCalledWith(
      "I was unable to fetch this user's profile, sorry.",
    );
  });

  test("describes a player and records them", async () => {
    resolvesTo({});

    const { editReply } = await whois("gausie");
    const embed = embedFrom(editReply);

    expect(embed.title).toBe("**gausie** (#1197090)");
    expect(field(embed, "Class")).toBe("Seal Clubber");
    expect(field(embed, "Level")).toBe("30");
    expect(field(embed, "Ascensions")).toContain("1,234");
    expect(field(embed, "Commendations")).toBe("⭐ 2 • 🔘 1");
    expect(field(embed, "Favorite Food")).toBe("pizza");
    expect(field(embed, "Favorite Booze")).toBeUndefined();
    expect(field(embed, "Greenboxes")).toBe("_none_");
    expect(upsertPlayerInfo).toHaveBeenCalledWith(
      1197090,
      "gausie",
      profile.createdDate,
    );
  });

  test("marks an online player", async () => {
    resolvesTo({ isOnline: vi.fn(async () => true) });

    const { editReply } = await whois("gausie");
    const embed = embedFrom(editReply);

    expect(embed.title).toContain("📶");
    expect(field(embed, "Last Login")).toBe("Currently online");
  });

  test("shows an astral spirit without their run details", async () => {
    resolvesTo({ level: 0 });

    const { editReply } = await whois("gausie");
    const embed = embedFrom(editReply);

    expect(field(embed, "Level")).toBe("∞");
    expect(field(embed, "Ascensions")).toBeUndefined();
    expect(greenboxInfo).not.toHaveBeenCalled();
  });

  test("links greenbox services that have data", async () => {
    resolvesTo({});
    greenboxInfo.mockResolvedValue({
      link: "https://greenbox.example",
      date: new Date("2026-01-01T00:00:00Z"),
    });

    const { editReply } = await whois("gausie");

    expect(field(embedFrom(editReply), "Greenboxes")).toContain(
      "[Greenbox](https://greenbox.example)",
    );
  });

  test("shows raffle wins and the linked Discord account", async () => {
    resolvesTo({});
    findPlayerWithRaffleWins.mockResolvedValue({
      playerId: 1197090,
      playerName: "gausie",
      discordId: "141813190901137408",
      raffleWins: [{ place: 1 }, { place: 2 }, { place: 2 }],
    });

    const { editReply } = await whois("gausie");
    const embed = embedFrom(editReply);

    expect(field(embed, "Raffle Wins")).toBe("🥇🥈🥈");
    expect(field(embed, "Discord")).toContain("141813190901137408");
  });

  test("alerts and apologises when the reply fails", async () => {
    resolvesTo({});
    const fake = fakeInteraction({ options: { player: "gausie" } });
    fake.editReply.mockRejectedValueOnce(new Error("boom"));

    await execute(fake.interaction, ctx);

    expect(alert).toHaveBeenCalled();
    expect(fake.editReply).toHaveBeenLastCalledWith(
      "I was unable to fetch this user, sorry. I might be unable to log in!",
    );
  });
});
