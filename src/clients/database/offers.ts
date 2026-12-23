import type { Kysely } from "kysely";

import type { DB } from "./types.ts";

export function createOffersTable(db: Kysely<DB>) {
  return {
    async getTopOffersForItem(itemId: number, limit: number) {
      return await db
        .selectFrom("StandingOffer")
        .innerJoin("Player", "Player.playerId", "StandingOffer.buyerId")
        .selectAll("Player")
        .select([
          "StandingOffer.price",
          "StandingOffer.itemId",
          "StandingOffer.offeredAt",
        ])
        .where("StandingOffer.itemId", "=", itemId)
        .where("Player.discordId", "is not", null)
        .orderBy("StandingOffer.price", "desc")
        .orderBy("StandingOffer.offeredAt", "asc")
        .limit(limit)
        .execute();
    },

    async deleteOffer(buyerId: number, itemId: number) {
      const result = await db
        .deleteFrom("StandingOffer")
        .where("buyerId", "=", buyerId)
        .where("itemId", "=", itemId)
        .executeTakeFirst();
      return Number(result.numDeletedRows) > 0;
    },

    async upsertOffer(buyerId: number, itemId: number, price: number) {
      const now = new Date();
      await db
        .insertInto("StandingOffer")
        .values({ buyerId, itemId, price, offeredAt: now })
        .onConflict((oc) =>
          oc.columns(["buyerId", "itemId"]).doUpdateSet({
            price,
            offeredAt: now,
          }),
        )
        .execute();
    },

    async countBetterOffers(itemId: number, price: number) {
      const result = await db
        .selectFrom("StandingOffer")
        .select(db.fn.countAll<string>().as("count"))
        .where("itemId", "=", itemId)
        .where("price", ">", BigInt(price))
        .executeTakeFirstOrThrow();
      return Number(result.count);
    },

    async getAllOffersWithBuyers() {
      return await db
        .selectFrom("StandingOffer")
        .innerJoin("Player", "Player.playerId", "StandingOffer.buyerId")
        .select([
          "StandingOffer.itemId",
          "StandingOffer.price",
          "Player.playerId",
          "Player.playerName",
        ])
        .execute();
    },
  };
}
