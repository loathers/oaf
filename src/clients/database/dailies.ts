import { LoathingDate } from "kol.js";
import { sql } from "kysely";

import { db } from "./client.js";

export async function upsertDailySubmission(
  key: string,
  value: string,
  playerId: number,
  gameday: number,
) {
  await db
    .insertInto("DailySubmission")
    .values({ key, value, playerId, gameday })
    .onConflict((oc) =>
      oc.columns(["key", "playerId", "gameday"]).doUpdateSet({ value }),
    )
    .execute();
}

export type SubmissionSummary = {
  key: string;
  value: string;
  topCount: number;
  totalCount: number;
};

export async function getSubmissionSummaryForKey(
  key: string,
  gameday: number,
): Promise<SubmissionSummary | null> {
  const results = await sql<{
    key: string;
    value: string;
    topCount: string;
    totalCount: string;
  }>`
    SELECT "key", "value", "topCount", "totalCount" FROM (
      SELECT ds."key", ds."value",
        COUNT(*) as "topCount",
        SUM(COUNT(*)) OVER () as "totalCount",
        ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC) as rn
      FROM "DailySubmission" ds
      INNER JOIN "Player" p ON p."playerId" = ds."playerId"
      WHERE ds."key" = ${key} AND ds."gameday" = ${gameday}
        AND p."crowdsourcingIgnored" = FALSE
      GROUP BY ds."key", ds."value"
    ) sub
    WHERE rn = 1
  `.execute(db);
  const row = results.rows[0];
  if (!row) return null;
  return {
    ...row,
    topCount: Number(row.topCount),
    totalCount: Number(row.totalCount),
  };
}

export async function getDissentersForKey(
  key: string,
  gameday: number,
  consensusValue: string,
) {
  return await db
    .selectFrom("DailySubmission")
    .innerJoin("Player", "Player.playerId", "DailySubmission.playerId")
    .select([
      "Player.playerId",
      "Player.playerName",
      "Player.discordId",
      "Player.crowdsourcingIgnored",
      "DailySubmission.value",
    ])
    .where("DailySubmission.key", "=", key)
    .where("DailySubmission.gameday", "=", gameday)
    .where("DailySubmission.value", "!=", consensusValue)
    .execute();
}

export async function isPlayerIgnoredForCrowdsourcing(
  playerId: number,
): Promise<boolean> {
  const player = await db
    .selectFrom("Player")
    .select("crowdsourcingIgnored")
    .where("playerId", "=", playerId)
    .executeTakeFirst();
  return player?.crowdsourcingIgnored ?? false;
}

export async function setCrowdsourcingIgnored(
  playerId: number,
  ignored: boolean,
) {
  await db
    .updateTable("Player")
    .set({ crowdsourcingIgnored: ignored })
    .where("playerId", "=", playerId)
    .execute();
}

export async function clearDailySubmissions(currentGameday: number) {
  await db
    .deleteFrom("DailySubmission")
    .where("gameday", "<", currentGameday)
    .execute();
}

export async function upsertDaily(
  key: string,
  gameday: number,
  value: string,
  thresholdReached: boolean,
) {
  await db
    .insertInto("Daily")
    .values({ key, gameday, value, thresholdReached })
    .onConflict((oc) =>
      oc.columns(["key", "gameday"]).doUpdateSet({ value, thresholdReached }),
    )
    .execute();
}

export async function deleteDaily(key: string, gameday: number) {
  await db
    .deleteFrom("Daily")
    .where("key", "=", key)
    .where("gameday", "=", gameday)
    .execute();
}

export async function getDaily(
  key: string,
  gameday = LoathingDate.gameDayFromRealDate(new Date()),
) {
  return await db
    .selectFrom("Daily")
    .selectAll()
    .where("key", "=", key)
    .where("gameday", "=", gameday)
    .executeTakeFirst();
}

export async function getDailiesForGameday(gameday: number) {
  return await db
    .selectFrom("Daily")
    .selectAll()
    .where("gameday", "=", gameday)
    .execute();
}

export async function getDailiesForGamedayRange(from: number, to: number) {
  return await db
    .selectFrom("Daily")
    .selectAll()
    .where("gameday", ">=", from)
    .where("gameday", "<=", to)
    .execute();
}

export async function getDailySubmissionsForKey(key: string, gameday: number) {
  return await db
    .selectFrom("DailySubmission")
    .innerJoin("Player", "Player.playerId", "DailySubmission.playerId")
    .select([
      "Player.playerId",
      "Player.playerName",
      "Player.crowdsourcingIgnored",
      "DailySubmission.value",
      "DailySubmission.submittedAt",
    ])
    .where("DailySubmission.key", "=", key)
    .where("DailySubmission.gameday", "=", gameday)
    .orderBy("DailySubmission.value")
    .orderBy("DailySubmission.submittedAt")
    .execute();
}

export async function getSubmissionCountsForGameday(gameday: number) {
  const rows = await db
    .selectFrom("DailySubmission")
    .select(["key", db.fn.countAll<number>().as("count")])
    .where("gameday", "=", gameday)
    .groupBy("key")
    .execute();
  return new Map(rows.map((r) => [r.key, r.count]));
}

export async function getLatestDailies() {
  const results = await sql<{
    key: string;
    value: string;
    gameday: number;
  }>`
    SELECT DISTINCT ON ("key") "key", "value", "gameday"
    FROM "Daily"
    ORDER BY "key", "gameday" DESC
  `.execute(db);
  return results.rows;
}
