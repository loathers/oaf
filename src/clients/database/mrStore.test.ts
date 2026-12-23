import { sql } from "kysely";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

// This is a real-database integration test for upsertMrStoreItemByName. It only
// runs when TEST_DATABASE_URL points at a throwaway Postgres, as CI provides.
vi.mock("../../config.ts", async (importOriginal) => {
  const { config } = await importOriginal<typeof import("../../config.ts")>();
  const DATABASE_URL = process.env.TEST_DATABASE_URL ?? config.DATABASE_URL;
  return { config: { ...config, DATABASE_URL } };
});

const { db } = await import("./client.ts");
const { upsertMrStoreItemByName, setMrStoreItemRemovedFromStore } =
  await import("./mrStore.ts");

const NAME = "__test_mrstoreitem_upsert__";
const MONTH = new Date("2099-01-01");

const describeIfDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeIfDb("upsertMrStoreItemByName (integration)", () => {
  beforeAll(async () => {
    // Mirror the real schema so ON CONFLICT hits the same *partial* unique index.
    await sql`
      CREATE TABLE IF NOT EXISTS "MrStoreItem" (
        "id" SERIAL PRIMARY KEY,
        "itemName" TEXT,
        "itemDescid" INTEGER,
        "itemImage" TEXT,
        "month" DATE,
        "mraCost" INTEGER NOT NULL DEFAULT 1,
        "currency" TEXT NOT NULL DEFAULT 'mr_accessory',
        "category" TEXT NOT NULL CHECK ("category" IN ('iotm', 'ioty', 'other')),
        "subscriberItem" BOOLEAN NOT NULL DEFAULT false,
        "addedToStore" TIMESTAMPTZ,
        "removedFromStore" TIMESTAMPTZ,
        "distributedToSubscribers" TIMESTAMPTZ
      )
    `.execute(db);
    await sql`
      CREATE UNIQUE INDEX IF NOT EXISTS "MrStoreItem_itemName_key"
      ON "MrStoreItem" ("itemName") WHERE "itemName" IS NOT NULL
    `.execute(db);
  });

  beforeEach(async () => {
    await db.deleteFrom("MrStoreItem").where("itemName", "=", NAME).execute();
  });

  afterAll(async () => {
    await db.deleteFrom("MrStoreItem").where("itemName", "=", NAME).execute();
    await db.destroy();
  });

  // Regression: the unique index on itemName is partial (WHERE "itemName" IS NOT
  // NULL). Without repeating that predicate in the ON CONFLICT target, Postgres
  // raises 42P10 on every upsert, which silently aborted checkStore.
  test("a conflicting upsert does not throw", async () => {
    await upsertMrStoreItemByName({
      itemName: NAME,
      category: "iotm",
      month: MONTH,
      subscriberItem: false,
      addedToStore: new Date("2099-01-01T03:30:00Z"),
    });

    await expect(
      upsertMrStoreItemByName({
        itemName: NAME,
        category: "iotm",
        month: MONTH,
        subscriberItem: false,
        addedToStore: new Date("2099-02-01T03:30:00Z"),
      }),
    ).resolves.not.toThrow();
  });

  // Regression: addedToStore must reflect the true entry, not be bumped on every
  // rollover the item stays in the store.
  test("addedToStore is preserved while the item stays in store, and reset on re-entry", async () => {
    const entry = new Date("2099-01-01T03:30:00Z");
    await upsertMrStoreItemByName({
      itemName: NAME,
      category: "iotm",
      month: MONTH,
      subscriberItem: false,
      addedToStore: entry,
    });

    // Still in store on a later rollover - entry must be preserved.
    await upsertMrStoreItemByName({
      itemName: NAME,
      category: "iotm",
      month: MONTH,
      subscriberItem: false,
      addedToStore: new Date("2099-02-01T03:30:00Z"),
    });

    let row = await db
      .selectFrom("MrStoreItem")
      .select("addedToStore")
      .where("itemName", "=", NAME)
      .executeTakeFirstOrThrow();
    expect(row.addedToStore?.toISOString()).toBe(entry.toISOString());

    // Item leaves, then re-enters later - entry should now update.
    await setMrStoreItemRemovedFromStore(
      NAME,
      new Date("2099-02-15T03:30:00Z"),
    );
    const reentry = new Date("2099-03-01T03:30:00Z");
    await upsertMrStoreItemByName({
      itemName: NAME,
      category: "iotm",
      month: MONTH,
      subscriberItem: false,
      addedToStore: reentry,
    });

    row = await db
      .selectFrom("MrStoreItem")
      .select("addedToStore")
      .where("itemName", "=", NAME)
      .executeTakeFirstOrThrow();
    expect(row.addedToStore?.toISOString()).toBe(reentry.toISOString());
  });
});
