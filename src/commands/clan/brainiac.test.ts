import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./brainiac.ts";

const resolve = vi.fn();
const findPlayerWithRaffleWins = vi.fn();
const setPlayerBrainiac = vi.fn();

const ctx = fakeContext({
  kol: { players: { resolve } },
  db: { players: { findPlayerWithRaffleWins, setPlayerBrainiac } },
});

async function brainiac(player: string, available: boolean | null = null) {
  const fake = fakeInteraction({ options: { player, available } });
  await execute(fake.interaction, ctx);
  return fake;
}

describe("/brainiac", () => {
  test("marks a player as available by default", async () => {
    resolve.mockResolvedValue({ id: 1197090, name: "gausie" });

    const { editReply } = await brainiac("gausie");

    expect(setPlayerBrainiac).toHaveBeenCalledWith(1197090, "gausie", true);
    expect(editReply).toHaveBeenCalledWith(
      "Added user _gausie_ to the list of players always available to help with skills.",
    );
  });

  test("can mark a player as unavailable", async () => {
    resolve.mockResolvedValue({ id: 1197090, name: "gausie" });

    const { editReply } = await brainiac("gausie", false);

    expect(setPlayerBrainiac).toHaveBeenCalledWith(1197090, "gausie", false);
    expect(editReply).toHaveBeenCalledWith(
      "Removed user _gausie_ from the list of players always available to help with skills.",
    );
  });

  test("passes on problems identifying the player", async () => {
    resolve.mockResolvedValue(null);

    const { editReply } = await brainiac("nobody");

    expect(editReply).toHaveBeenCalledWith(
      "According to KoL, player nobody does not exist.",
    );
    expect(setPlayerBrainiac).not.toHaveBeenCalled();
  });
});
