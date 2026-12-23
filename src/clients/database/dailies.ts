import { LoathingDate } from "kol.js";
import { type Kysely, sql } from "kysely";

import type { DB } from "./types.ts";

export type SubmissionSummary = {
  key: string;
  value: string;
  topCount: number;
  totalCount: number;
};

export function createDailiesTable(db: Kysely<DB>) {
  return {
    async upsertDailySubmission(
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
    },

    async getSubmissionSummaryForKey(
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
    },

    async getDissentersForKey(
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
    },

    async isPlayerIgnoredForCrowdsourcing(playerId: number): Promise<boolean> {
      const player = await db
        .selectFrom("Player")
        .select("crowdsourcingIgnored")
        .where("playerId", "=", playerId)
        .executeTakeFirst();
      return player?.crowdsourcingIgnored ?? false;
    },

    async setCrowdsourcingIgnored(playerId: number, ignored: boolean) {
      await db
        .updateTable("Player")
        .set({ crowdsourcingIgnored: ignored })
        .where("playerId", "=", playerId)
        .execute();
    },

    async clearDailySubmissions(currentGameday: number) {
      await db
        .deleteFrom("DailySubmission")
        .where("gameday", "<", currentGameday)
        .execute();
    },

    async upsertDaily(
      key: string,
      gameday: number,
      value: string,
      thresholdReached: boolean,
    ) {
      await db
        .insertInto("Daily")
        .values({ key, gameday, value, thresholdReached })
        .onConflict((oc) =>
          oc
            .columns(["key", "gameday"])
            .doUpdateSet({ value, thresholdReached }),
        )
        .execute();
    },

    async deleteDaily(key: string, gameday: number) {
      await db
        .deleteFrom("Daily")
        .where("key", "=", key)
        .where("gameday", "=", gameday)
        .execute();
    },

    async getDaily(
      key: string,
      gameday = LoathingDate.gameDayFromRealDate(new Date()),
    ) {
      return await db
        .selectFrom("Daily")
        .selectAll()
        .where("key", "=", key)
        .where("gameday", "=", gameday)
        .executeTakeFirst();
    },

    async getDailiesForGameday(gameday: number) {
      return await db
        .selectFrom("Daily")
        .selectAll()
        .where("gameday", "=", gameday)
        .execute();
    },

    async getDailiesForGamedayRange(from: number, to: number) {
      return await db
        .selectFrom("Daily")
        .selectAll()
        .where("gameday", ">=", from)
        .where("gameday", "<=", to)
        .execute();
    },

    async getDailySubmissionsForKey(key: string, gameday: number) {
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
    },

    async getSubmissionCountsForGameday(gameday: number) {
      const rows = await db
        .selectFrom("DailySubmission")
        .select(["key", db.fn.countAll<number>().as("count")])
        .where("gameday", "=", gameday)
        .groupBy("key")
        .execute();
      return new Map(rows.map((r) => [r.key, r.count]));
    },

    async getLatestDailies() {
      return await db
        .selectFrom("Daily")
        .select(["key", "value", "gameday"])
        .distinctOn("key")
        .orderBy("key")
        .orderBy("gameday", "desc")
        .execute();
    },
  };
}
