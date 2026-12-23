import type { APIEmbed, EmbedBuilder } from "discord.js";
import {
  BookmobileNotInTownError,
  BookmobileParseError,
} from "kol.js/domains/Bookmobile";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./bookmobile.ts";

const visit = vi.fn();
const findThingByName = vi.fn();
const getWikiLink = vi.fn();

const ctx = fakeContext({
  kol: { bookmobile: { visit } },
  dol: { findThingByName, getWikiLink },
});

async function bookmobile() {
  const fake = fakeInteraction();
  await execute(fake.interaction, ctx);
  return fake;
}

function embedFrom(editReply: ReturnType<typeof vi.fn>): APIEmbed {
  const [{ embeds }] = editReply.mock.calls[0] as [
    { embeds: { toJSON(): APIEmbed }[] },
  ];
  return embeds[0].toJSON();
}

function field(embed: APIEmbed, name: string) {
  return embed.fields?.find((f) => f.name === name)?.value;
}

beforeEach(() => {
  visit.mockResolvedValue({
    title: "Cookbook of the Damned",
    copies: "12",
    price: 125000,
  });
  findThingByName.mockReturnValue(null);
});

describe("/bookmobile", () => {
  test("describes the book on offer", async () => {
    const { editReply } = await bookmobile();
    const embed = embedFrom(editReply);

    expect(embed.title).toBe("The Bookmobile");
    expect(field(embed, "Book")).toBe("Cookbook of the Damned");
    expect(field(embed, "Copies left")).toBe("12");
    expect(field(embed, "Current price")).toBe("125,000 🥩");
  });

  test("links and pictures a book it recognises", async () => {
    findThingByName.mockReturnValue({
      name: "Cookbook of the Damned",
      addImageToEmbed: (embed: EmbedBuilder) =>
        embed.setThumbnail("https://example.com/book.gif"),
    });
    getWikiLink.mockReturnValue("https://wiki.example/Cookbook");

    const { editReply } = await bookmobile();
    const embed = embedFrom(editReply);

    expect(field(embed, "Book")).toBe(
      "[Cookbook of the Damned](https://wiki.example/Cookbook)",
    );
    expect(embed.thumbnail?.url).toBe("https://example.com/book.gif");
  });

  test("says when the bookmobile isn't in town", async () => {
    visit.mockRejectedValue(new BookmobileNotInTownError());

    const { editReply } = await bookmobile();

    expect(editReply).toHaveBeenCalledWith(
      "The Bookmobile doesn't seem to be in town!",
    );
  });

  test("says when the bookmobile page can't be parsed", async () => {
    visit.mockRejectedValue(new BookmobileParseError());

    const { editReply } = await bookmobile();

    expect(editReply).toHaveBeenCalledWith(
      "I wasn't able to understand what The Bookmobile bro said",
    );
  });

  test("lets other errors through", async () => {
    visit.mockRejectedValue(new Error("boom"));

    await expect(bookmobile()).rejects.toThrow("boom");
  });
});
