import { db } from "./client.js";

export async function createReminder(data: {
  guildId: string | null;
  channelId: string;
  userId: string;
  messageContents: string;
  reminderDate: Date;
  interactionReplyId: string | null;
}) {
  await db.insertInto("Reminder").values(data).execute();
}

export async function deleteOldSentReminders(before: Date) {
  const result = await db
    .deleteFrom("Reminder")
    .where("reminderSent", "=", true)
    .where("reminderDate", "<", before)
    .executeTakeFirst();
  return Number(result.numDeletedRows);
}

export async function getDueReminders() {
  return await db
    .selectFrom("Reminder")
    .selectAll()
    .where("reminderDate", "<=", new Date())
    .where("reminderSent", "=", false)
    .execute();
}

export async function markReminderSent(id: number) {
  await db
    .updateTable("Reminder")
    .set({ reminderSent: true })
    .where("id", "=", id)
    .execute();
}
