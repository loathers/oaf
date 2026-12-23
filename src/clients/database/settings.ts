import { db } from "./client.ts";

export async function getGlobalsMessage(gameday: number) {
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
}

export async function setGlobalsMessage(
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
}

export type JoustState = {
  lastSeenJoustTime: string | null;
  // The lastSeenJoustTime at which we last announced odds, not when odds posted
  oddsAnnouncedFor: string | null;
};

export async function getJoustState() {
  const row = await db
    .selectFrom("Setting")
    .selectAll()
    .where("key", "=", "joust_state")
    .executeTakeFirst();
  if (!row) return null;
  return row.value as JoustState;
}

export async function setJoustState(value: JoustState) {
  await db
    .insertInto("Setting")
    .values({ key: "joust_state", value })
    .onConflict((oc) => oc.column("key").doUpdateSet({ value }))
    .execute();
}
