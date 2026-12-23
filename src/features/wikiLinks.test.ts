import { EmbedBuilder, Events, MessageType } from "discord.js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext } from "../utils/testing.ts";
import { init } from "./wikiLinks.ts";

const getEmbed = vi.fn();
const alert = vi.fn();
const on = vi.fn();

const ctx = fakeContext({
  dol: { getEmbed },
  discord: { alert, on },
});

describe("[[wiki]] messages", () => {
  let onMessage: (message: unknown) => void;

  beforeEach(() => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    getEmbed.mockImplementation(async (query: string) =>
      new EmbedBuilder().setTitle(query),
    );
    init(ctx);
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
