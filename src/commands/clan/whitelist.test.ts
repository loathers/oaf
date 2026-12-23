import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./whitelist.ts";

const assertNotRollover = vi.fn();
const addPlayerToWhitelist = vi.fn();
const findPlayerWithRaffleWins = vi.fn();

const ctx = fakeContext({
  config: { WHITELIST_ROLE_IDS: "10,20" },
  kol: { assertNotRollover, clan: { addPlayerToWhitelist } },
  db: { players: { findPlayerWithRaffleWins } },
});

function memberWithRoles(...roles: string[]) {
  return { roles: { cache: new Set(roles) } };
}

async function whitelist(player: string, roles = ["20"]) {
  const fake = fakeInteraction({
    options: { player },
    member: memberWithRoles(...roles),
  });
  await execute(fake.interaction, ctx);
  return fake;
}

describe("/whitelist", () => {
  test("ignores interactions outside the guild", async () => {
    const fake = fakeInteraction({
      options: { player: "<@141813190901137408>" },
    });

    await execute(fake.interaction, ctx);

    expect(fake.reply).not.toHaveBeenCalled();
    expect(fake.deferReply).not.toHaveBeenCalled();
  });

  test("refuses members without a whitelisting role", async () => {
    const { reply, deferReply } = await whitelist("<@141813190901137408>", [
      "30",
    ]);

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "You are not permitted to edit clan whitelists.",
      }),
    );
    expect(deferReply).not.toHaveBeenCalled();
    expect(addPlayerToWhitelist).not.toHaveBeenCalled();
  });

  test("only accepts a user mention", async () => {
    const { editReply } = await whitelist("gausie");

    expect(editReply).toHaveBeenCalledWith(
      "Can only whitelist via user mention, and I don't see a user mention in the string gausie",
    );
    expect(addPlayerToWhitelist).not.toHaveBeenCalled();
  });

  test("accepts a nickname mention", async () => {
    findPlayerWithRaffleWins.mockResolvedValue(null);

    await whitelist("<@!141813190901137408>");

    expect(findPlayerWithRaffleWins).toHaveBeenCalledWith({
      discordId: "141813190901137408",
    });
  });

  test("says when the user hasn't claimed an account", async () => {
    findPlayerWithRaffleWins.mockResolvedValue(null);

    const { editReply } = await whitelist("<@141813190901137408>");

    expect(findPlayerWithRaffleWins).toHaveBeenCalledWith({
      discordId: "141813190901137408",
    });
    expect(editReply).toHaveBeenCalledWith(
      "Couldn't find a kol account associated with discord user <@141813190901137408>",
    );
    expect(addPlayerToWhitelist).not.toHaveBeenCalled();
  });

  test("adds the player to every dungeon clan whitelist", async () => {
    findPlayerWithRaffleWins.mockResolvedValue({
      playerId: 1197090,
      playerName: "gausie",
    });

    const { editReply } = await whitelist("<@141813190901137408>");

    expect(addPlayerToWhitelist.mock.calls).toEqual([
      [1197090, 2047008362, 2],
      [1197090, 2047008363, 2],
      [1197090, 2047008364, 2],
    ]);
    expect(editReply).toHaveBeenCalledWith({
      content: "Added player gausie (#1197090) to all managed clan whitelists.",
    });
  });
});
