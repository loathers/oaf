import { type Kysely, sql } from "kysely";

import type { DB } from "./types.ts";

export function createFlowersTable(db: Kysely<DB>) {
  return {
    async getLatestFlowerPrices() {
      return await db
        .selectFrom("FlowerPrices")
        .selectAll()
        .orderBy("createdAt", "desc")
        .limit(1)
        .executeTakeFirst();
    },

    async getFlowerPriceHistory(since: Date) {
      return await db
        .selectFrom("FlowerPrices")
        .selectAll()
        .where("createdAt", ">=", since)
        .orderBy("createdAt", "asc")
        .execute();
    },

    async getFlowerPriceHistoryBucketed(
      since: Date,
      bucketInterval: "hour" | "day",
    ) {
      return await db
        .selectFrom("FlowerPrices")
        .select([
          sql<Date>`date_trunc(${sql.lit(bucketInterval)}, "createdAt")`.as(
            "createdAt",
          ),
          sql<number>`(array_agg(red ORDER BY "createdAt" ASC))[1]::int`.as(
            "redOpen",
          ),
          sql<number>`max(red)`.as("redHigh"),
          sql<number>`min(red)`.as("redLow"),
          sql<number>`(array_agg(red ORDER BY "createdAt" DESC))[1]::int`.as(
            "red",
          ),
          sql<number>`(array_agg(white ORDER BY "createdAt" ASC))[1]::int`.as(
            "whiteOpen",
          ),
          sql<number>`max(white)`.as("whiteHigh"),
          sql<number>`min(white)`.as("whiteLow"),
          sql<number>`(array_agg(white ORDER BY "createdAt" DESC))[1]::int`.as(
            "white",
          ),
          sql<number>`(array_agg(blue ORDER BY "createdAt" ASC))[1]::int`.as(
            "blueOpen",
          ),
          sql<number>`max(blue)`.as("blueHigh"),
          sql<number>`min(blue)`.as("blueLow"),
          sql<number>`(array_agg(blue ORDER BY "createdAt" DESC))[1]::int`.as(
            "blue",
          ),
        ])
        .where("createdAt", ">=", since)
        .groupBy(sql`date_trunc(${sql.lit(bucketInterval)}, "createdAt")`)
        .orderBy("createdAt", "asc")
        .execute();
    },

    async createFlowerPrices(prices: {
      red: number;
      white: number;
      blue: number;
    }) {
      await db.insertInto("FlowerPrices").values(prices).execute();
    },

    async deleteFlowerAlert(playerId: number) {
      await db
        .deleteFrom("FlowerPriceAlert")
        .where("playerId", "=", playerId)
        .execute();
    },

    async upsertFlowerAlert(playerId: number, price: number) {
      await db
        .insertInto("FlowerPriceAlert")
        .values({ playerId, price })
        .onConflict((oc) => oc.column("playerId").doUpdateSet({ price }))
        .execute();
    },

    async getTriggeredAlerts(prices: {
      red: number;
      white: number;
      blue: number;
    }) {
      return await db
        .selectFrom("FlowerPriceAlert")
        .innerJoin("Player", "Player.playerId", "FlowerPriceAlert.playerId")
        .select([
          "FlowerPriceAlert.price",
          "Player.playerId",
          "Player.playerName",
          "Player.discordId",
        ])
        .where(
          "FlowerPriceAlert.price",
          "<=",
          Math.max(prices.red, prices.white, prices.blue),
        )
        .execute();
    },
  };
}
