import type { APIEmbed } from "discord.js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./museum.ts";

const fetchMock = vi.fn();

function collection(rank: number, quantity: number, name: string) {
  return { rank, quantity, player: { name, id: 1 } };
}

function respond(status: number, collections = [collection(1, 5, "gausie")]) {
  fetchMock.mockResolvedValue(
    new Response(
      JSON.stringify({
        name: "Mr. Accessory",
        picture: "mracc",
        plural: "Mr. Accessories",
        description: "",
        collections,
      }),
      { status },
    ),
  );
}

async function museum(item: number) {
  const fake = fakeInteraction({ options: { item } });
  await execute(fake.interaction);
  return fake;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("/museum", () => {
  test("says when the museum doesn't know the item", async () => {
    respond(404);

    const { editReply } = await museum(194);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://museum.loathers.net/api/item/194",
    );
    expect(editReply).toHaveBeenCalledWith(
      "Item id 194 wasn't found on https://museum.loathers.net",
    );
  });

  test("says when no-one displays the item", async () => {
    respond(200, []);

    const { editReply } = await museum(194);

    expect(editReply).toHaveBeenCalledWith(
      "That item exists but no-one has one in their display case!",
    );
  });

  test("ranks collections, grouping ties", async () => {
    respond(200, [
      collection(4, 10, "d"),
      collection(1, 1234, "a"),
      collection(2, 50, "b"),
      collection(2, 50, "c"),
    ]);

    const { editReply } = await museum(194);
    const [{ content, embeds }] = editReply.mock.calls[0];
    const embed: APIEmbed = embeds[0].toJSON();

    expect(content).toBe(
      '[Browse the full "Mr. Accessory" leaderboard](https://museum.loathers.net/item/194)',
    );
    expect(embed.fields?.[0]).toEqual({
      name: 'Top 10 "Mr. Accessory" Collections',
      value: "🥇 - a - 1,234\n🥈 - b, c - 50\n#4 - d - 10",
    });
    expect(embed.thumbnail?.url).toContain("/itemimages/mracc.gif");
  });

  test("abbreviates a rank shared by lots of players", async () => {
    respond(
      200,
      ["a", "b", "c", "d", "e"].map((name) => collection(1, 1, name)),
    );

    const { editReply } = await museum(194);
    const [{ embeds }] = editReply.mock.calls[0];

    expect(embeds[0].toJSON().fields[0].value).toBe(
      "🥇 - a, b, c, and many more... - 1",
    );
  });
});
