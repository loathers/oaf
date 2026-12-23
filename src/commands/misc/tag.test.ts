import type { AutocompleteInteraction } from "discord.js";
import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { autocomplete, execute, init } from "./tag.ts";

const findTagByName = vi.fn();
const getAllTagNames = vi.fn();

const ctx = fakeContext({ db: { tags: { findTagByName, getAllTagNames } } });

async function suggest(focused: string) {
  const fake = fakeInteraction<AutocompleteInteraction>({ focused });
  await autocomplete(fake.interaction);
  return fake.respond.mock.calls[0][0];
}

describe("/tag", () => {
  test("links to the tagged message", async () => {
    findTagByName.mockResolvedValue({
      guildId: "1",
      channelId: "2",
      messageId: "3",
    });
    const fake = fakeInteraction({ options: { tag: "Hello" } });

    await execute(fake.interaction, ctx);

    expect(findTagByName).toHaveBeenCalledWith("hello");
    expect(fake.editReply).toHaveBeenCalledWith(
      "[Click to jump to message tagged with **hello**](https://discord.com/channels/1/2/3)",
    );
  });

  test("says when no tag matches", async () => {
    findTagByName.mockResolvedValue(undefined);
    const fake = fakeInteraction({ options: { tag: "nope" } });

    await execute(fake.interaction, ctx);

    expect(fake.editReply).toHaveBeenCalledWith(
      "No tag was found matching **nope**",
    );
  });

  test("autocompletes from the cached tag names", async () => {
    getAllTagNames.mockResolvedValue(["hello", "help", "goodbye"]);
    await init(ctx);

    expect(await suggest(" HEL ")).toEqual([
      { name: "hello", value: "hello" },
      { name: "help", value: "help" },
    ]);
    expect(await suggest("")).toHaveLength(3);
  });

  test("offers at most 25 suggestions", async () => {
    getAllTagNames.mockResolvedValue(
      Array.from({ length: 30 }, (_, i) => `tag${i}`),
    );
    await init(ctx);

    expect(await suggest("tag")).toHaveLength(25);
  });
});
