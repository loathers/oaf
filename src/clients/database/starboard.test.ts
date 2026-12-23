import { sql } from "kysely";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "vitest";

import { createDatabase } from "./client.ts";

// Only runs when TEST_DATABASE_URL points at a throwaway Postgres, as CI provides.
const database = createDatabase(
  process.env.TEST_DATABASE_URL ?? "postgres://placeholder/oaf",
);
const db = database.kysely;
const {
  adoptStarboardMessages,
  claimStarboardMessage,
  deleteStarboardMessage,
  findStarboardMessage,
  findStarboardMessageByPostId,
  releaseStarboardMessage,
  setStarboardPost,
  suppressStarboardMessage,
} = database.starboard;

const SOURCE = "__test_starboard_source__";
const CHANNEL = "__test_starboard_channel__";

const describeIfDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

describeIfDb("starboard claim (integration)", () => {
  beforeAll(async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS "StarboardMessage" (
        "sourceMessageId" TEXT PRIMARY KEY,
        "sourceChannelId" TEXT NOT NULL,
        "starboardMessageId" TEXT,
        "score" INTEGER NOT NULL DEFAULT 0,
        "suppressed" BOOLEAN NOT NULL DEFAULT false,
        "adopted" BOOLEAN NOT NULL DEFAULT false,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `.execute(db);
    await sql`
      CREATE UNIQUE INDEX IF NOT EXISTS "StarboardMessage_starboardMessageId_key"
      ON "StarboardMessage" ("starboardMessageId")
    `.execute(db);
  });

  beforeEach(async () => {
    await db
      .deleteFrom("StarboardMessage")
      .where("sourceChannelId", "=", CHANNEL)
      .execute();
  });

  afterAll(async () => {
    await db
      .deleteFrom("StarboardMessage")
      .where("sourceChannelId", "=", CHANNEL)
      .execute();
    await db.destroy();
  });

  const claim = () =>
    claimStarboardMessage({
      sourceMessageId: SOURCE,
      sourceChannelId: CHANNEL,
    });

  test("grants the claim for a message never seen before", async () => {
    expect(await claim()).toBe(true);
    expect(await findStarboardMessage(SOURCE)).toMatchObject({
      sourceMessageId: SOURCE,
      starboardMessageId: null,
      score: 0,
      suppressed: false,
    });
  });

  test("refuses a second claim while a post exists", async () => {
    await claim();
    await setStarboardPost(SOURCE, "post-1", 5);

    expect(await claim()).toBe(false);
  });

  test("grants the claim to exactly one of two racing evaluations", async () => {
    const [first, second] = await Promise.all([claim(), claim()]);

    expect([first, second].filter(Boolean)).toHaveLength(1);
  });

  test("grants the claim again after the message is released", async () => {
    await claim();
    await setStarboardPost(SOURCE, "post-1", 5);
    await releaseStarboardMessage(SOURCE);

    expect(await claim()).toBe(true);
  });

  test("refuses the claim a crash left behind", async () => {
    await claim();

    expect(await claim()).toBe(false);
  });

  test("keeps a suppressed row when the message is released", async () => {
    await claim();
    await suppressStarboardMessage(SOURCE);
    await releaseStarboardMessage(SOURCE);

    expect(await findStarboardMessage(SOURCE)).toMatchObject({
      suppressed: true,
    });
    expect(await claim()).toBe(false);
  });

  test("never grants the claim for a suppressed message", async () => {
    await claim();
    await setStarboardPost(SOURCE, "post-1", 5);
    await suppressStarboardMessage(SOURCE);

    expect(await claim()).toBe(false);
  });

  test("finds a row by the id of the post we made", async () => {
    await claim();
    await setStarboardPost(SOURCE, "post-1", 5);

    expect(await findStarboardMessageByPostId("post-1")).toMatchObject({
      sourceMessageId: SOURCE,
    });
  });

  test("forgets the post id when we release it, so our own delete is not seen as manual", async () => {
    await claim();
    await setStarboardPost(SOURCE, "post-1", 5);
    await releaseStarboardMessage(SOURCE);

    expect(await findStarboardMessageByPostId("post-1")).toBeUndefined();
  });

  test("reports whether recording a post found the row", async () => {
    await claim();
    expect(await setStarboardPost(SOURCE, "post-1", 5)).toBe(true);

    await deleteStarboardMessage(SOURCE);
    expect(await setStarboardPost(SOURCE, "post-2", 5)).toBe(false);
  });

  test("hands back the post id when deleting the row, in one round trip", async () => {
    await claim();
    await setStarboardPost(SOURCE, "post-1", 5);

    expect(await deleteStarboardMessage(SOURCE)).toBe("post-1");
    expect(await findStarboardMessage(SOURCE)).toBeUndefined();
  });

  test("reports no post id when deleting a row we never posted", async () => {
    await claim();

    expect(await deleteStarboardMessage(SOURCE)).toBeNull();
  });

  test("reports no post id when there was no row at all", async () => {
    expect(await deleteStarboardMessage(SOURCE)).toBeNull();
  });

  test("adopted messages hold the previous bot's post", async () => {
    await adoptStarboardMessages([
      {
        sourceMessageId: SOURCE,
        sourceChannelId: CHANNEL,
        starboardMessageId: "old-post",
      },
    ]);

    expect(await findStarboardMessage(SOURCE)).toMatchObject({
      suppressed: false,
      adopted: true,
      starboardMessageId: "old-post",
    });
    expect(await claim()).toBe(false);
  });

  test("an adopted message is claimable once released", async () => {
    await adoptStarboardMessages([
      {
        sourceMessageId: SOURCE,
        sourceChannelId: CHANNEL,
        starboardMessageId: "old-post",
      },
    ]);
    await releaseStarboardMessage(SOURCE);

    expect(await claim()).toBe(true);
    expect(await findStarboardMessage(SOURCE)).toMatchObject({
      adopted: false,
    });
  });

  test("adoption is re-runnable over rows that already exist", async () => {
    await adoptStarboardMessages([
      {
        sourceMessageId: SOURCE,
        sourceChannelId: CHANNEL,
        starboardMessageId: "old-post",
      },
    ]);

    await expect(
      adoptStarboardMessages([
        {
          sourceMessageId: SOURCE,
          sourceChannelId: CHANNEL,
          starboardMessageId: "old-post",
        },
      ]),
    ).resolves.toBeUndefined();
  });
});
