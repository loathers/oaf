import type { APIEmbed, AutocompleteInteraction } from "discord.js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { autocomplete, execute, init } from "./mafia.ts";

const alert = vi.fn();
const fetch = vi.fn();

const config = {
  MAFIA_CUSTOM_SEARCH: "context",
  GOOGLE_API_KEY: "key",
};

const ctx = fakeContext({ config, discord: { alert } });

const STANDARD_LIBRARY = `
export function myHp(): number;
export function toItem(name: string): Item;
export function toItem(id: number): Item;
export declare const notAFunction: number;
`;

beforeEach(() => {
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function mafia(
  subcommand: string,
  options: Record<string, string>,
  context = ctx,
) {
  const fake = fakeInteraction({ subcommand, options });
  await execute(fake.interaction, context);
  return fake;
}

function embedFrom(editReply: ReturnType<typeof vi.fn>): APIEmbed {
  const [{ embeds }] = editReply.mock.calls[0] as [
    { embeds: { toJSON(): APIEmbed }[] },
  ];
  return embeds[0].toJSON();
}

describe("/mafia wiki", () => {
  test("replies with the top search result", async () => {
    fetch.mockResolvedValue(
      Response.json({ items: [{ link: "https://wiki.kolmafia.us/top" }] }),
    );

    const { editReply } = await mafia("wiki", { term: "maximize" });

    expect(String(fetch.mock.calls[0][0])).toContain("q=maximize");
    expect(editReply).toHaveBeenCalledWith(
      expect.objectContaining({ content: "https://wiki.kolmafia.us/top" }),
    );
  });

  test("says when nothing was found", async () => {
    fetch.mockResolvedValue(Response.json({}));

    const { editReply } = await mafia("wiki", { term: "xyzzy" });

    expect(editReply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: `"xyzzy" wasn't found. Please refine your search.`,
      }),
    );
  });

  test("alerts when the search fails", async () => {
    fetch.mockResolvedValue(new Response(null, { status: 500 }));

    const { editReply } = await mafia("wiki", { term: "maximize" });

    expect(alert).toHaveBeenCalled();
    expect(embedFrom(editReply).description).toBe(
      "Something is wrong with wiki searching but maintainers have been alerted",
    );
  });

  test("says when searching isn't configured", async () => {
    const { editReply } = await mafia(
      "wiki",
      { term: "maximize" },
      fakeContext({ config: { ...config, MAFIA_CUSTOM_SEARCH: undefined } }),
    );

    expect(fetch).not.toHaveBeenCalled();
    expect(editReply).toHaveBeenCalledWith(
      "Searching the KoLmafia wiki hasn't been configured.",
    );
  });

  test("says when there's no Google API key to search with", async () => {
    const { editReply } = await mafia(
      "wiki",
      { term: "maximize" },
      fakeContext({
        config: { ...config, GOOGLE_API_KEY: undefined },
        discord: { alert },
      }),
    );

    expect(alert).not.toHaveBeenCalled();
    expect(editReply).toHaveBeenCalledWith(
      "Searching the KoLmafia wiki hasn't been configured.",
    );
  });
});

describe("/mafia js", () => {
  beforeEach(() => {
    fetch.mockImplementation(async () => new Response(STANDARD_LIBRARY));
  });

  test("shows every signature of the function", async () => {
    const { editReply } = await mafia("js", { function: "toItem" });

    expect(editReply).toHaveBeenCalledWith(
      expect.objectContaining({
        content:
          "```ts\nfunction toItem(name: string): Item;\nfunction toItem(id: number): Item;\n```",
      }),
    );
  });

  test("says when there's no such function", async () => {
    const { editReply } = await mafia("js", { function: "notAFunction" });

    expect(embedFrom(editReply).description).toBe(
      `A function called "notAFunction" wasn't found in the latest mafia standard library.`,
    );
  });

  test("uses the cached standard library", async () => {
    await init();
    fetch.mockClear();

    await mafia("js", { function: "myHp" });

    expect(fetch).not.toHaveBeenCalled();
  });

  test("checks for a newer standard library before giving up", async () => {
    await init();
    fetch.mockResolvedValueOnce(
      new Response(`${STANDARD_LIBRARY}export function newThing(): void;\n`),
    );

    const { editReply } = await mafia("js", { function: "newThing" });

    expect(editReply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "```ts\nfunction newThing(): void;\n```",
      }),
    );
  });

  test("autocompletes function names", async () => {
    await init();
    const fake = fakeInteraction<AutocompleteInteraction>({ focused: "TOI" });

    await autocomplete(fake.interaction);

    expect(fake.respond).toHaveBeenCalledWith([
      { name: "toItem", value: "toItem" },
    ]);
  });
});
