import {
  type APIEmbed,
  type AutocompleteInteraction,
  EmbedBuilder,
} from "discord.js";
import { describe, expect, test, vi } from "vitest";

import { WikiSearchError } from "../../clients/wiki.ts";
import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { autocomplete, execute } from "./wiki.ts";

const getEmbed = vi.fn();
const getAllPageTitles = vi.fn();
const alert = vi.fn();
const on = vi.fn();

const ctx = fakeContext({
  dol: { getEmbed },
  wiki: { getAllPageTitles },
  discord: { alert, on },
});

async function wiki(term: string) {
  const fake = fakeInteraction({ options: { term } });
  await execute(fake.interaction, ctx);
  const [{ embeds }] = fake.editReply.mock.calls[0] as [
    { embeds: { toJSON(): APIEmbed }[] },
  ];
  return embeds[0].toJSON();
}

describe("/wiki", () => {
  test("replies with the embed for the term", async () => {
    getEmbed.mockResolvedValue(new EmbedBuilder().setTitle("Hermit"));

    expect((await wiki("hermit")).title).toBe("Hermit");
    expect(getEmbed).toHaveBeenCalledWith("hermit");
  });

  test("says when nothing was found", async () => {
    getEmbed.mockResolvedValue(null);

    expect((await wiki("xyzzy")).description).toBe(
      `"xyzzy" wasn't found. Please refine your search.`,
    );
  });

  test("explains rate limiting without alerting", async () => {
    getEmbed.mockRejectedValue(new WikiSearchError("search", undefined, 403));

    expect((await wiki("hermit")).description).toBe(
      "The wiki is currently rate limiting the bot. Please try again later.",
    );
    expect(alert).not.toHaveBeenCalled();
  });

  test("alerts on other search failures", async () => {
    getEmbed.mockRejectedValue(
      new WikiSearchError("fetch", "https://wiki.example", 500),
    );

    expect((await wiki("hermit")).description).toBe(
      "Something is wrong with wiki searching but maintainers have been alerted",
    );
    expect(alert).toHaveBeenCalledWith(
      'Wiki search query failed unexpectedly on step "fetch" (https://wiki.example)',
      undefined,
      expect.any(WikiSearchError),
    );
  });

  test("lets unexpected errors through", async () => {
    getEmbed.mockRejectedValue(new Error("boom"));

    await expect(wiki("hermit")).rejects.toThrow("boom");
  });
});

describe("/wiki autocomplete", () => {
  async function suggest(focused: string) {
    const fake = fakeInteraction<AutocompleteInteraction>({ focused });
    await autocomplete(fake.interaction, ctx);
    return fake.respond.mock.calls[0][0];
  }

  test("suggests matching page titles in order", async () => {
    getAllPageTitles.mockResolvedValue(["Zap", "Hermit", "hermit permit"]);

    expect(await suggest("HERM")).toEqual([
      { name: "Hermit", value: "Hermit" },
      { name: "hermit permit", value: "hermit permit" },
    ]);
  });

  test("suggests nothing when titles can't be loaded", async () => {
    getAllPageTitles.mockRejectedValue(new Error("boom"));

    expect(await suggest("herm")).toEqual([]);
  });
});
