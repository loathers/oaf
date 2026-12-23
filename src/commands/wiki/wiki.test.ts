import {
  type APIEmbed,
  type AutocompleteInteraction,
  EmbedBuilder,
  Events,
  MessageType,
} from "discord.js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { WikiSearchError } from "../../clients/wiki.ts";
import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { autocomplete, execute, init } from "./wiki.ts";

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

describe("[[wiki]] messages", () => {
  let onMessage: (message: unknown) => void;

  beforeEach(async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    getAllPageTitles.mockResolvedValue([]);
    getEmbed.mockImplementation(async (query: string) =>
      new EmbedBuilder().setTitle(query),
    );
    await init(ctx);
    const [[event, handler]] = on.mock.calls;
    expect(event).toBe(Events.MessageCreate);
    onMessage = handler;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function fakeMessage(content: string, { bot = false } = {}) {
    const edit = vi.fn();
    const reply = vi.fn(async () => ({ edit }));
    const react = vi.fn();
    const message = {
      content,
      type: MessageType.Default,
      author: { bot },
      member: { id: "member" },
      channel: { isSendable: () => true },
      react,
      reply,
    };
    return { message, edit, reply, react };
  }

  async function post(content: string) {
    const fake = fakeMessage(content);
    onMessage(fake.message);
    await vi.waitFor(() => expect(fake.edit).toHaveBeenCalled());
    return fake;
  }

  test("searches for each bracketed term", async () => {
    const { react, reply, edit } = await post(
      "what are [[hermit]] and [[zap]]",
    );

    expect(react).toHaveBeenCalledWith("🔎");
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: `<@member> is searching for "hermit" and "zap"...`,
      }),
    );
    expect(edit).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "<@member> searched for...",
        embeds: [expect.any(EmbedBuilder), expect.any(EmbedBuilder)],
      }),
    );
  });

  test("nudges towards /wiki when the message is only a search", async () => {
    const { react, edit } = await post("[[hermit]]");

    expect(react).toHaveBeenCalledWith("<:kol_mad:516763545657016320>");
    expect(edit).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.stringContaining(
          "you could have just run `/wiki hermit`",
        ),
      }),
    );
  });

  test("only searches for the first three terms", async () => {
    const { reply } = await post("[[a]] [[b]] [[c]] [[d]]");

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content:
          "Detected too many wiki invocations in one message. Returning first three invocations only.",
      }),
    );
    expect(getEmbed).toHaveBeenCalledTimes(3);
  });

  test("ignores bots", async () => {
    const { message, react } = fakeMessage("[[hermit]]", { bot: true });

    onMessage(message);
    await Promise.resolve();

    expect(react).not.toHaveBeenCalled();
  });
});
