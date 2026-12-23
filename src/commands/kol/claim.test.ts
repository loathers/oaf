import { MessageFlags } from "discord.js";
import { RolloverError } from "kol.js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import {
  checkPlayer,
  execute,
  generatePlayer,
  intDiv,
  playerSecret,
} from "./claim.ts";

const SALT = "test-salt";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("intDiv", () => {
  test("divides evenly", () => {
    expect(intDiv(10, 5)).toEqual([2, 0]);
  });

  test("returns remainder", () => {
    expect(intDiv(7, 3)).toEqual([2, 1]);
  });

  test("handles dividend smaller than divisor", () => {
    expect(intDiv(3, 10)).toEqual([0, 3]);
  });

  test("handles zero dividend", () => {
    expect(intDiv(0, 5)).toEqual([0, 0]);
  });
});

describe("playerSecret", () => {
  test("pads short secrets to 16 characters", () => {
    const secret = playerSecret(SALT, 1);
    expect(secret).toBe("test-salt-100000");
    expect(secret).toHaveLength(16);
  });

  test("includes player id in secret", () => {
    expect(playerSecret(SALT, 42)).toContain("42");
    expect(playerSecret(SALT, 1197090)).toContain("1197090");
  });
});

describe("generatePlayer / checkPlayer round-trip", () => {
  test("a generated token round-trips through verification", async () => {
    const playerId = 1197090;
    const hex = await generatePlayer(SALT, playerId);
    const [decodedId, valid] = await checkPlayer(SALT, hex);

    expect(decodedId).toBe(playerId);
    expect(valid).toBe(true);
  });

  test("works for small player ids", async () => {
    const playerId = 42;
    const hex = await generatePlayer(SALT, playerId);
    const [decodedId, valid] = await checkPlayer(SALT, hex);

    expect(decodedId).toBe(playerId);
    expect(valid).toBe(true);
  });

  test("works for player id 1", async () => {
    const playerId = 1;
    const hex = await generatePlayer(SALT, playerId);
    const [decodedId, valid] = await checkPlayer(SALT, hex);

    expect(decodedId).toBe(playerId);
    expect(valid).toBe(true);
  });

  test("works for large player ids", async () => {
    const playerId = 3_500_000;
    const hex = await generatePlayer(SALT, playerId);
    const [decodedId, valid] = await checkPlayer(SALT, hex);

    expect(decodedId).toBe(playerId);
    expect(valid).toBe(true);
  });

  test("different player ids produce different tokens", async () => {
    const hex1 = await generatePlayer(SALT, 100);
    const hex2 = await generatePlayer(SALT, 200);

    expect(hex1).not.toBe(hex2);
  });

  test("produces a hex string", async () => {
    const hex = await generatePlayer(SALT, 1197090);
    expect(hex).toMatch(/^[0-9a-f]+$/);
  });
});

describe("token validation", () => {
  test("a tampered token fails verification", async () => {
    const hex = await generatePlayer(SALT, 1197090);
    const lastChar = hex[hex.length - 1];
    const tampered =
      hex.slice(0, -1) +
      (lastChar === "0" ? "1" : String(Number(lastChar) - 1));
    const [, valid] = await checkPlayer(SALT, tampered);

    expect(valid).toBe(false);
  });

  test("a token within the tolerance window still validates", async () => {
    // Pin to a known period boundary so timing is deterministic
    vi.setSystemTime(0);
    const playerId = 1197090;
    const hex = await generatePlayer(SALT, playerId);

    // TOTP_PERIOD is 120s, epochTolerance is [120, 0] so one past period allowed.
    // At 130s we're in the next period but the previous period is tolerated.
    vi.advanceTimersByTime(130_000);

    const [decodedId, valid] = await checkPlayer(SALT, hex);

    expect(decodedId).toBe(playerId);
    expect(valid).toBe(true);
  });

  test("a token just beyond the tolerance window fails", async () => {
    vi.setSystemTime(0);
    const playerId = 1197090;
    const hex = await generatePlayer(SALT, playerId);

    // Token was for period 0 (0-120s). Tolerance allows one past period.
    // At 240s we're in period 2, looking back only covers period 1, not period 0.
    vi.advanceTimersByTime(240_000);

    const [decodedId, valid] = await checkPlayer(SALT, hex);

    expect(decodedId).toBe(playerId);
    expect(valid).toBe(false);
  });

  test("a completely bogus hex string fails", async () => {
    const [, valid] = await checkPlayer(SALT, "deadbeef");
    expect(valid).toBe(false);
  });

  test("a token for one player does not validate as another", async () => {
    const hex = await generatePlayer(SALT, 100);
    // Manually swap the player id portion by re-encoding with a different player
    const decoded = parseInt(hex, 16);
    const [, tokenPart] = intDiv(decoded, 1e6);
    const forged = Number(
      `200${tokenPart.toString().padStart(6, "0")}`,
    ).toString(16);
    const [decodedId, valid] = await checkPlayer(SALT, forged);

    expect(decodedId).toBe(200);
    expect(valid).toBe(false);
  });
});

describe("/claim", () => {
  const assertNotRollover = vi.fn();
  const fetchPlayer = vi.fn();
  const clearDiscordId = vi.fn();
  const claimPlayer = vi.fn();
  const fetchGuild = vi.fn();
  const fetchMember = vi.fn();
  const fetchRole = vi.fn();
  const addRole = vi.fn();

  const ctx = fakeContext({
    config: {
      SALT,
      KOL_USER: "OAF Bot",
      GUILD_ID: "guild",
      VERIFIED_ROLE_ID: "verified",
    },
    kol: { assertNotRollover, players: { fetch: fetchPlayer } },
    db: { players: { clearDiscordId, claimPlayer } },
    discord: { guilds: { fetch: fetchGuild } },
  });

  const guild = { members: { fetch: fetchMember } };
  const createdDate = new Date("2010-01-01T00:00:00Z");

  async function claim(token: string | null, inGuild = true) {
    const fake = fakeInteraction({
      options: { token },
      user: { id: "123", username: "gausie" },
      guild: inGuild ? guild : undefined,
    });
    await execute(fake.interaction, ctx);
    return fake;
  }

  beforeEach(() => {
    fetchGuild.mockResolvedValue(guild);
    fetchMember.mockResolvedValue({
      user: { username: "gausie" },
      guild: { roles: { fetch: fetchRole } },
      roles: { add: addRole },
    });
    fetchRole.mockResolvedValue({ id: "verified" });
    fetchPlayer.mockResolvedValue({ id: 1197090, name: "gausie", createdDate });
    clearDiscordId.mockResolvedValue(0);
  });

  test("explains how to get a token when given none", async () => {
    const { reply } = await claim(null);

    expect(reply).toHaveBeenCalledWith({
      content:
        "Get a verification token by sending `/msg OAF_Bot claim` in chat",
      flags: [MessageFlags.Ephemeral],
    });
    expect(assertNotRollover).not.toHaveBeenCalled();
  });

  test("refuses during rollover", async () => {
    assertNotRollover.mockImplementationOnce(() => {
      throw new RolloverError();
    });

    await expect(claim("abc")).rejects.toThrow(RolloverError);
    expect(claimPlayer).not.toHaveBeenCalled();
  });

  test("refuses an invalid token", async () => {
    const { editReply } = await claim("deadbeef");

    expect(editReply).toHaveBeenCalledWith(
      expect.stringContaining("That code is invalid."),
    );
    expect(fetchPlayer).not.toHaveBeenCalled();
    expect(claimPlayer).not.toHaveBeenCalled();
  });

  test("links the player, grants the verified role and replies privately", async () => {
    const token = await generatePlayer(SALT, 1197090);

    const { deferReply, editReply } = await claim(token);

    expect(deferReply).toHaveBeenCalledWith({
      flags: [MessageFlags.Ephemeral],
    });
    expect(fetchMember).toHaveBeenCalledWith("123");
    expect(fetchPlayer).toHaveBeenCalledWith(1197090);
    expect(clearDiscordId).toHaveBeenCalledWith("123");
    expect(claimPlayer).toHaveBeenCalledWith(
      1197090,
      "gausie",
      "123",
      createdDate,
    );
    expect(fetchRole).toHaveBeenCalledWith("verified");
    expect(addRole).toHaveBeenCalledWith({ id: "verified" });
    expect(editReply).toHaveBeenCalledWith(
      "Your Discord account has been successfully linked with `gausie (#1197090)`.",
    );
  });

  test("mentions that a previous link was replaced", async () => {
    clearDiscordId.mockResolvedValue(1);
    const token = await generatePlayer(SALT, 1197090);

    const { editReply } = await claim(token);

    expect(editReply).toHaveBeenCalledWith(
      expect.stringContaining("Any previous link will have been removed."),
    );
  });

  test("finds the member in the configured guild when claimed by DM", async () => {
    const token = await generatePlayer(SALT, 1197090);

    await claim(token, false);

    expect(fetchGuild).toHaveBeenCalledWith("guild");
    expect(claimPlayer).toHaveBeenCalled();
  });

  test("doesn't link a player KoL can't find", async () => {
    fetchPlayer.mockResolvedValue(null);
    const token = await generatePlayer(SALT, 1197090);

    const { editReply } = await claim(token);

    expect(clearDiscordId).not.toHaveBeenCalled();
    expect(claimPlayer).not.toHaveBeenCalled();
    expect(editReply).toHaveBeenCalledWith(
      "I couldn't find the player that code belongs to. Please try again later.",
    );
  });
});
