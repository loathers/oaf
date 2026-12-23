import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./done.ts";

const resolve = vi.fn();
const findPlayerWithRaffleWins = vi.fn();
const setPlayerDoneWithSkills = vi.fn();

const ctx = fakeContext({
  kol: { players: { resolve } },
  db: { players: { findPlayerWithRaffleWins, setPlayerDoneWithSkills } },
});

async function done(player: string, isDone: boolean | null = null) {
  const fake = fakeInteraction({ options: { player, done: isDone } });
  await execute(fake.interaction, ctx);
  return fake;
}

describe("/done", () => {
  test("marks a player as done by default", async () => {
    resolve.mockResolvedValue({ id: 1197090, name: "gausie" });

    const { editReply } = await done("gausie");

    expect(setPlayerDoneWithSkills).toHaveBeenCalledWith(
      1197090,
      "gausie",
      true,
    );
    expect(editReply).toHaveBeenCalledWith(
      "Added user _gausie_ to the list of players done with skills.",
    );
  });

  test("can mark a player as not done", async () => {
    resolve.mockResolvedValue({ id: 1197090, name: "gausie" });

    const { editReply } = await done("gausie", false);

    expect(setPlayerDoneWithSkills).toHaveBeenCalledWith(
      1197090,
      "gausie",
      false,
    );
    expect(editReply).toHaveBeenCalledWith(
      "Removed user _gausie_ from the list of players done with skills.",
    );
  });

  test("passes on problems identifying the player", async () => {
    const { editReply } = await done("f@rt");

    expect(editReply).toHaveBeenCalledWith(
      expect.stringContaining("you know that isn't a player"),
    );
    expect(setPlayerDoneWithSkills).not.toHaveBeenCalled();
  });
});
