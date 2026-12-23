import type { Kysely } from "kysely";

import type { DB } from "./types.ts";

export type JoustState = {
  lastSeenJoustTime: string | null;
  // The lastSeenJoustTime at which we last announced odds, not when odds posted
  oddsAnnouncedFor: string | null;
};

export function createSettingsTable(db: Kysely<DB>) {
  return {
    async getGlobalsMessage(gameday: number) {
      const row = await db
        .selectFrom("Setting")
        .selectAll()
        .where("key", "=", "globals_message")
        .executeTakeFirst();
      if (!row) return null;
      const data = row.value as {
        messageId: string;
        channelId: string;
        gameday: number;
      };
      if (data.gameday !== gameday) return null;
      return data;
    },

    async setGlobalsMessage(
      messageId: string,
      channelId: string,
      gameday: number,
    ) {
      const value = { messageId, channelId, gameday };
      await db
        .insertInto("Setting")
        .values({ key: "globals_message", value })
        .onConflict((oc) => oc.column("key").doUpdateSet({ value }))
        .execute();
    },

    async getJoustState() {
      const row = await db
        .selectFrom("Setting")
        .selectAll()
        .where("key", "=", "joust_state")
        .executeTakeFirst();
      if (!row) return null;
      return row.value as JoustState;
    },

    async setJoustState(value: JoustState) {
      await db
        .insertInto("Setting")
        .values({ key: "joust_state", value })
        .onConflict((oc) => oc.column("key").doUpdateSet({ value }))
        .execute();
    },
  };
}
