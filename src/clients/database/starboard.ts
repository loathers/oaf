import type { Kysely } from "kysely";

import type { DB, StarboardMessage } from "./types.ts";

export function createStarboardTable(db: Kysely<DB>) {
  async function findStarboardMessage(sourceMessageId: string) {
    return await db
      .selectFrom("StarboardMessage")
      .selectAll()
      .where("sourceMessageId", "=", sourceMessageId)
      .executeTakeFirst();
  }

  async function findStarboardMessageByPostId(starboardMessageId: string) {
    return await db
      .selectFrom("StarboardMessage")
      .selectAll()
      .where("starboardMessageId", "=", starboardMessageId)
      .executeTakeFirst();
  }

  // Reserves the right to post before we actually post, so a crash between the
  // two heals on the next evaluation rather than double-posting. A row that
  // already holds a post id (or is suppressed) is not ours to claim; one left
  // behind by an unstarring or a crash is.
  async function claimStarboardMessage(data: {
    sourceMessageId: string;
    sourceChannelId: string;
  }) {
    const inserted = await db
      .insertInto("StarboardMessage")
      .values(data)
      .onConflict((oc) => oc.column("sourceMessageId").doNothing())
      .returning("sourceMessageId")
      .executeTakeFirst();

    if (inserted) return true;

    const existing = await findStarboardMessage(data.sourceMessageId);
    return existing?.starboardMessageId === null && !existing.suppressed;
  }

  async function updateStarboardMessage(
    sourceMessageId: string,
    data: Partial<
      Pick<StarboardMessage, "starboardMessageId" | "score" | "suppressed">
    >,
  ) {
    await db
      .updateTable("StarboardMessage")
      .set(data)
      .where("sourceMessageId", "=", sourceMessageId)
      .execute();
  }

  async function setStarboardPost(
    sourceMessageId: string,
    starboardMessageId: string,
    score: number,
  ) {
    await updateStarboardMessage(sourceMessageId, {
      starboardMessageId,
      score,
    });
  }

  async function setStarboardScore(sourceMessageId: string, score: number) {
    await updateStarboardMessage(sourceMessageId, { score });
  }

  async function clearStarboardPost(sourceMessageId: string) {
    await updateStarboardMessage(sourceMessageId, {
      starboardMessageId: null,
      score: 0,
    });
  }

  async function suppressStarboardMessage(sourceMessageId: string) {
    await updateStarboardMessage(sourceMessageId, {
      suppressed: true,
      starboardMessageId: null,
    });
  }

  // Returns the id of the post we made for it, if we had made one, so the caller
  // can tidy up in one round trip. Deleting the row before the post means our own
  // deletion is not mistaken for a human removing it.
  async function deleteStarboardMessage(sourceMessageId: string) {
    const deleted = await db
      .deleteFrom("StarboardMessage")
      .where("sourceMessageId", "=", sourceMessageId)
      .returning("starboardMessageId")
      .executeTakeFirst();
    return deleted?.starboardMessageId ?? null;
  }

  // One-off cutover helper: marks messages the previous starboard bot already
  // posted so we never post them a second time. Its posts aren't ours to edit.
  async function adoptStarboardMessages(
    rows: { sourceMessageId: string; sourceChannelId: string }[],
  ) {
    if (rows.length === 0) return;
    await db
      .insertInto("StarboardMessage")
      .values(rows.map((row) => ({ ...row, suppressed: true })))
      .onConflict((oc) => oc.column("sourceMessageId").doNothing())
      .execute();
  }

  return {
    findStarboardMessage,
    findStarboardMessageByPostId,
    claimStarboardMessage,
    setStarboardPost,
    setStarboardScore,
    clearStarboardPost,
    suppressStarboardMessage,
    deleteStarboardMessage,
    adoptStarboardMessages,
  };
}
