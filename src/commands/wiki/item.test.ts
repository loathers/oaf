import type {
  APIEmbed,
  AutocompleteInteraction,
  EmbedBuilder,
} from "discord.js";
import { describe, expect, test, vi } from "vitest";

import type { Item } from "../../things/Item.ts";
import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { autocomplete, execute } from "./item.ts";

// Item has private fields, so no plain fake can satisfy its type
function asItems(fakes: { id: number; name: string }[]) {
  return fakes as unknown as Item[];
}

const items = asItems(
  [
    { id: 1, name: "seal-clubbing club" },
    { id: 2, name: "seal tooth" },
    { id: 3, name: "seal" },
    { id: 4, name: "hermit permit" },
  ].map((item) => ({
    ...item,
    addToEmbed: vi.fn(async (embed: EmbedBuilder) =>
      embed.setDescription(`all about ${item.name}`),
    ),
  })),
);

const ctx = fakeContext({
  dol: {
    items,
    findItemById: (id: number) => items.find((i) => i.id === id),
    getWikiLink: (item: { name: string }) =>
      `https://wiki.example/${encodeURIComponent(item.name)}`,
  },
});

async function item(id: number) {
  const fake = fakeInteraction({ options: { item: id } });
  await execute(fake.interaction, ctx);
  const [{ embeds }] = fake.editReply.mock.calls[0] as [
    { embeds: { toJSON(): APIEmbed }[] },
  ];
  return embeds[0].toJSON();
}

describe("/item", () => {
  test("describes the item", async () => {
    const embed = await item(2);

    expect(embed.title).toBe("seal tooth");
    expect(embed.url).toBe("https://wiki.example/seal%20tooth");
    expect(embed.description).toBe("all about seal tooth");
  });

  test("says when the item doesn't exist", async () => {
    expect((await item(999)).description).toBe("Item could not be found.");
  });
});

describe("/item autocomplete", () => {
  async function suggest(focused: string) {
    const fake = fakeInteraction<AutocompleteInteraction>({ focused });
    await autocomplete(fake.interaction, ctx);
    return fake.respond.mock.calls[0][0];
  }

  test("suggests matching items, exact match first", async () => {
    expect(await suggest("SEAL")).toEqual([
      { name: "seal", value: 3 },
      { name: "seal-clubbing club", value: 1 },
      { name: "seal tooth", value: 2 },
    ]);
  });

  test("offers at most 25 suggestions", async () => {
    const many = asItems(
      Array.from({ length: 30 }, (_, id) => ({ id, name: `item ${id}` })),
    );

    const fake = fakeInteraction<AutocompleteInteraction>({ focused: "item" });
    await autocomplete(fake.interaction, fakeContext({ dol: { items: many } }));

    expect(fake.respond.mock.calls[0][0]).toHaveLength(25);
  });
});
