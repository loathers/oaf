import { type Kysely, sql } from "kysely";

import type { DB } from "./types.ts";

export function createMrStoreTable(db: Kysely<DB>) {
  return {
    async upsertMrStoreItemByName(data: {
      itemName: string;
      itemDescid?: number | null;
      itemImage?: string | null;
      category: "iotm" | "ioty" | "other";
      month?: Date | null;
      mraCost?: number;
      currency?: "mr_accessory" | "uncle_buck";
      subscriberItem?: boolean;
      addedToStore?: Date | null;
    }) {
      // Subscriber items may have a nameless row pre-created for this month by the
      // subs-rolling webhook (upsertSubsRoll); claim it rather than inserting a dupe.
      if (data.subscriberItem && data.month) {
        const existing = await db
          .selectFrom("MrStoreItem")
          .selectAll()
          .where("month", "=", data.month)
          .where("subscriberItem", "=", true)
          .where("itemName", "is", null)
          .executeTakeFirst();

        if (existing) {
          await db
            .updateTable("MrStoreItem")
            .set({
              itemName: data.itemName,
              itemDescid: data.itemDescid ?? null,
              itemImage: data.itemImage ?? null,
              mraCost: data.mraCost,
              currency: data.currency,
              addedToStore: data.addedToStore ?? null,
            })
            .where("id", "=", existing.id)
            .execute();
          return;
        }
      }

      await db
        .insertInto("MrStoreItem")
        .values({
          itemName: data.itemName,
          itemDescid: data.itemDescid ?? null,
          itemImage: data.itemImage ?? null,
          category: data.category,
          month: data.month ?? null,
          ...(data.mraCost !== undefined && { mraCost: data.mraCost }),
          currency: data.currency,
          subscriberItem: data.subscriberItem ?? false,
          addedToStore: data.addedToStore ?? null,
        })
        .onConflict((oc) =>
          // The unique index on itemName is partial (WHERE "itemName" IS NOT NULL),
          // so the conflict target must repeat the predicate for Postgres to infer it.
          oc
            .column("itemName")
            .where("itemName", "is not", null)
            .doUpdateSet((eb) => ({
              itemDescid: data.itemDescid ?? null,
              itemImage: data.itemImage ?? null,
              ...(data.mraCost !== undefined && { mraCost: data.mraCost }),
              currency: data.currency,
              // Preserve the original entry; only (re)set addedToStore when the item
              // is genuinely (re-)entering - previously removed, or never recorded.
              addedToStore: sql`CASE WHEN ${eb.ref("MrStoreItem.removedFromStore")} IS NOT NULL OR ${eb.ref("MrStoreItem.addedToStore")} IS NULL THEN ${eb.ref("excluded.addedToStore")} ELSE ${eb.ref("MrStoreItem.addedToStore")} END`,
            })),
        )
        .execute();
    },

    async upsertSubsRoll(month: Date, distributedAt: Date) {
      const existing = await db
        .selectFrom("MrStoreItem")
        .selectAll()
        .where("month", "=", month)
        .where("subscriberItem", "=", true)
        .executeTakeFirst();

      if (existing) {
        await db
          .updateTable("MrStoreItem")
          .set({ distributedToSubscribers: distributedAt })
          .where("id", "=", existing.id)
          .execute();
        return;
      }

      await db
        .insertInto("MrStoreItem")
        .values({
          month,
          category: "iotm",
          subscriberItem: true,
          distributedToSubscribers: distributedAt,
        })
        .execute();
    },

    async setMrStoreItemRemovedFromStore(itemName: string, removedAt: Date) {
      await db
        .updateTable("MrStoreItem")
        .set({ removedFromStore: removedAt })
        .where("itemName", "=", itemName)
        .where("removedFromStore", "is", null)
        .execute();
    },

    async clearMrStoreItemRemovedFromStore(itemName: string) {
      await db
        .updateTable("MrStoreItem")
        .set({ removedFromStore: null })
        .where("itemName", "=", itemName)
        .execute();
    },

    async getMrStoreItemByName(itemName: string) {
      return await db
        .selectFrom("MrStoreItem")
        .selectAll()
        .where("itemName", "=", itemName)
        .executeTakeFirst();
    },

    async getMrStoreItemsInStore() {
      return await db
        .selectFrom("MrStoreItem")
        .selectAll()
        .where("addedToStore", "is not", null)
        .where("removedFromStore", "is", null)
        .where("itemName", "is not", null)
        .execute();
    },

    async getMrStoreItemEventsForDateRange(from: Date, to: Date) {
      return await db
        .selectFrom("MrStoreItem")
        .selectAll()
        .where((eb) =>
          eb.or([
            eb.and([
              eb("addedToStore", ">=", from),
              eb("addedToStore", "<=", to),
            ]),
            eb.and([
              eb("removedFromStore", ">=", from),
              eb("removedFromStore", "<=", to),
            ]),
            eb.and([
              eb("distributedToSubscribers", ">=", from),
              eb("distributedToSubscribers", "<=", to),
            ]),
          ]),
        )
        .execute();
    },

    async getMrStoreItemsForDateRange(from: Date, to: Date, itemName?: string) {
      let query = db
        .selectFrom("MrStoreItem")
        .selectAll()
        .where((eb) =>
          eb.or([
            // Added to store within the range
            eb.and([
              eb("addedToStore", ">=", from),
              eb("addedToStore", "<=", to),
            ]),
            // In store during the range (added before, removed after or still in)
            eb.and([
              eb("addedToStore", "<=", to),
              eb.or([
                eb("removedFromStore", "is", null),
                eb("removedFromStore", ">=", from),
              ]),
            ]),
          ]),
        )
        .orderBy("month", "asc");
      if (itemName !== undefined)
        query = query.where("itemName", "=", itemName);
      return await query.execute();
    },
  };
}
