import type { APIEmbed } from "discord.js";
import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./automatedfuture.ts";

const getScores = vi.fn();

const ctx = fakeContext({ kol: { automatedFuture: { getScores } } });

async function automatedFuture() {
  const fake = fakeInteraction();
  await execute(fake.interaction, ctx);
  return fake;
}

function fieldsFrom(editReply: ReturnType<typeof vi.fn>) {
  const [{ embeds }] = editReply.mock.calls[0] as [
    { embeds: { toJSON(): APIEmbed }[] },
  ];
  return embeds[0].toJSON().fields?.map((f) => [f.name, f.value]);
}

describe("/automatedfuture", () => {
  test("says when the scores can't be read", async () => {
    getScores.mockResolvedValue(null);

    const { editReply } = await automatedFuture();

    expect(editReply).toHaveBeenCalledWith(
      expect.stringContaining("The Time-Twitch Tower has faded"),
    );
  });

  test("shows both scores with the leader in bold", async () => {
    getScores.mockResolvedValue({ solenoids: 1200, bearings: 3400 });

    const { editReply } = await automatedFuture();

    expect(fieldsFrom(editReply)).toEqual([
      ["Spring Bros. Solenoids", "1,200"],
      ["**Boltsmann Bearings**", "3,400"],
    ]);
  });

  test("bolds neither side in a tie", async () => {
    getScores.mockResolvedValue({ solenoids: 5, bearings: 5 });

    const { editReply } = await automatedFuture();

    expect(fieldsFrom(editReply)).toEqual([
      ["Spring Bros. Solenoids", "5"],
      ["Boltsmann Bearings", "5"],
    ]);
  });
});
