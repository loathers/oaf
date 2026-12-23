import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./unwhitelist.ts";

const assertNotRollover = vi.fn();
const bootPlayer = vi.fn();
const removePlayerFromWhitelist = vi.fn();
const resolve = vi.fn();
const findPlayerWithRaffleWins = vi.fn();

const ctx = fakeContext({
  config: { WHITELIST_ROLE_IDS: "10,20" },
  kol: {
    assertNotRollover,
    clan: { bootPlayer, removePlayerFromWhitelist },
    players: { resolve },
  },
  db: { players: { findPlayerWithRaffleWins } },
});

function memberWithRoles(...roles: string[]) {
  return { roles: { cache: new Set(roles) } };
}

async function unwhitelist(player: string, roles = ["10"]) {
  const fake = fakeInteraction({
    options: { player },
    member: memberWithRoles(...roles),
  });
  await execute(fake.interaction, ctx);
  return fake;
}

describe("/unwhitelist", () => {
  test("refuses members without a whitelisting role", async () => {
    const { reply } = await unwhitelist("gausie", []);

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "You are not permitted to edit clan whitelists.",
      }),
    );
    expect(bootPlayer).not.toHaveBeenCalled();
  });

  test("passes on problems identifying the player", async () => {
    resolve.mockResolvedValue(null);

    const { editReply } = await unwhitelist("nobody");

    expect(editReply).toHaveBeenCalledWith(
      "According to KoL, player nobody does not exist.",
    );
    expect(bootPlayer).not.toHaveBeenCalled();
  });

  test("boots a player it has no record of", async () => {
    resolve.mockResolvedValue({ id: 1197090, name: "gausie" });
    findPlayerWithRaffleWins.mockResolvedValue(null);

    const { editReply } = await unwhitelist("gausie");

    expect(bootPlayer).toHaveBeenCalledTimes(3);
    expect(editReply).toHaveBeenCalledWith({
      content:
        "Booted player gausie (#1197090) from all managed clans and their whitelists.",
    });
  });

  test("boots and unwhitelists the player from every dungeon clan", async () => {
    resolve.mockResolvedValue({ id: 1197090, name: "gausie" });
    findPlayerWithRaffleWins.mockResolvedValue({
      playerId: 1197090,
      playerName: "gausie",
    });

    const { editReply } = await unwhitelist("gausie");

    const clans = [2047008362, 2047008363, 2047008364];
    expect(bootPlayer.mock.calls).toEqual(clans.map((c) => [1197090, c]));
    expect(removePlayerFromWhitelist.mock.calls).toEqual(
      clans.map((c) => [1197090, c]),
    );
    expect(editReply).toHaveBeenCalledWith({
      content:
        "Booted player gausie (#1197090) from all managed clans and their whitelists.",
    });
  });
});
