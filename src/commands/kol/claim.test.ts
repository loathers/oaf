import { MessageFlags } from "discord.js";
import { RolloverError } from "kol.js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { generatePlayer } from "../../lib/claim.ts";
import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./claim.ts";

const SALT = "test-salt";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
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
