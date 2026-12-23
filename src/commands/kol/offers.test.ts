import { type APIEmbed, MessageFlags } from "discord.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./offers.ts";

const item = {
  id: 194,
  name: "Mr. Accessory",
  plural: "Mr. Accessories",
  tradeable: true,
  gift: false,
  getImagePath: () => "/itemimages/mracc.gif",
};

const findItemById = vi.fn();
const getWikiLink = vi.fn(() => "https://wiki.example/Mr._Accessory");
const findPlayerByDiscordId = vi.fn();
const getTopOffersForItem = vi.fn();
const deleteOffer = vi.fn();
const upsertOffer = vi.fn();
const countBetterOffers = vi.fn();

const ctx = fakeContext({
  dol: { findItemById, getWikiLink },
  db: {
    players: { findPlayerByDiscordId },
    offers: {
      getTopOffersForItem,
      deleteOffer,
      upsertOffer,
      countBetterOffers,
    },
  },
});

async function offers(subcommand: string, options = {}) {
  const fake = fakeInteraction({ subcommand, options, user: { id: "123" } });
  await execute(fake.interaction, ctx);
  return fake;
}

beforeEach(() => {
  findItemById.mockReturnValue(item);
  findPlayerByDiscordId.mockResolvedValue({ playerId: 1197090 });
});

describe("/offers view", () => {
  test("refuses unknown items", async () => {
    findItemById.mockReturnValue(undefined);

    const { editReply } = await offers("view", { item: 1 });

    expect(editReply).toHaveBeenCalledWith("That item does not exist.");
  });

  test("refuses untradeable items", async () => {
    findItemById.mockReturnValue({ ...item, tradeable: false });

    const { editReply } = await offers("view", { item: 194 });

    expect(editReply).toHaveBeenCalledWith("Mr. Accessories cannot be traded.");
    expect(getTopOffersForItem).not.toHaveBeenCalled();
  });

  test("allows gift items even though they aren't tradeable", async () => {
    findItemById.mockReturnValue({ ...item, tradeable: false, gift: true });
    getTopOffersForItem.mockResolvedValue([]);

    const { editReply } = await offers("view", { item: 194 });

    expect(editReply).toHaveBeenCalledWith(
      "Mr. Accessories exist but no-one cares.",
    );
  });

  test("lists the top ten offers", async () => {
    getTopOffersForItem.mockResolvedValue([
      {
        playerId: 1197090,
        playerName: "gausie",
        discordId: "456",
        price: 25000000n,
      },
    ]);

    const { editReply } = await offers("view", { item: 194 });

    expect(getTopOffersForItem).toHaveBeenCalledWith(194, 10);
    const [{ embeds }] = editReply.mock.calls[0];
    const embed: APIEmbed = embeds[0].toJSON();
    expect(embed.title).toBe("Standing Offers for Mr. Accessory");
    expect(embed.url).toBe("https://wiki.example/Mr._Accessory");
    expect(embed.description).toContain("gausie (#1197090)");
    expect(embed.description).toContain("<@456>");
    expect(embed.description).toContain("buys at 25,000,000 Meat.");
  });
});

describe("/offers manage", () => {
  test("replies privately", async () => {
    countBetterOffers.mockResolvedValue(0);

    const { deferReply } = await offers("manage", { item: 194, price: 1 });

    expect(deferReply).toHaveBeenCalledWith({
      flags: [MessageFlags.Ephemeral],
    });
  });

  test("requires a linked account", async () => {
    findPlayerByDiscordId.mockResolvedValue(null);

    const { editReply } = await offers("manage", { item: 194, price: 100 });

    expect(findPlayerByDiscordId).toHaveBeenCalledWith("123");
    expect(editReply).toHaveBeenCalledWith(
      "You must first run /claim to link your Discord and KoL accounts.",
    );
    expect(upsertOffer).not.toHaveBeenCalled();
  });

  test("refuses unknown items", async () => {
    findItemById.mockReturnValue(undefined);

    const { editReply } = await offers("manage", { item: 1, price: 100 });

    expect(editReply).toHaveBeenCalledWith("That item does not exist.");
    expect(upsertOffer).not.toHaveBeenCalled();
  });

  test("refuses untradeable items", async () => {
    findItemById.mockReturnValue({ ...item, tradeable: false });

    const { editReply } = await offers("manage", { item: 194, price: 100 });

    expect(editReply).toHaveBeenCalledWith("Mr. Accessories cannot be traded.");
    expect(upsertOffer).not.toHaveBeenCalled();
  });

  test("posts an offer and says how many beat it", async () => {
    countBetterOffers.mockResolvedValue(1234);

    const { editReply } = await offers("manage", { item: 194, price: 5000 });

    expect(upsertOffer).toHaveBeenCalledWith(1197090, 194, 5000);
    expect(countBetterOffers).toHaveBeenCalledWith(194, 5000);
    expect(editReply).toHaveBeenCalledWith(
      "Offer posted successfully (currently beaten by 1,234 offer(s))",
    );
  });

  test("removes an offer for a price of 0", async () => {
    deleteOffer.mockResolvedValue(true);

    const { editReply } = await offers("manage", { item: 194, price: 0 });

    expect(deleteOffer).toHaveBeenCalledWith(1197090, 194);
    expect(upsertOffer).not.toHaveBeenCalled();
    expect(editReply).toHaveBeenCalledWith("Offer removed.");
  });

  test("says when there's no offer to remove", async () => {
    deleteOffer.mockResolvedValue(false);

    const { editReply } = await offers("manage", { item: 194, price: 0 });

    expect(editReply).toHaveBeenCalledWith(
      expect.stringContaining("You don't have an active offer for that item."),
    );
  });
});

test("/offers refuses an unknown subcommand", async () => {
  const { reply } = await offers("haggle");

  expect(reply).toHaveBeenCalledWith(
    expect.objectContaining({ flags: [MessageFlags.Ephemeral] }),
  );
});
