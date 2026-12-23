import type { Kysely } from "kysely";

import type { DB } from "./types.ts";

export function createRemindersTable(db: Kysely<DB>) {
  return {
    async createReminder(data: {
      guildId: string | null;
      channelId: string;
      userId: string;
      messageContents: string;
      reminderDate: Date;
      interactionReplyId: string | null;
    }) {
      await db.insertInto("Reminder").values(data).execute();
    },

    async deleteOldSentReminders(before: Date) {
      const result = await db
        .deleteFrom("Reminder")
        .where("reminderSent", "=", true)
        .where("reminderDate", "<", before)
        .executeTakeFirst();
      return Number(result.numDeletedRows);
    },

    async getDueReminders() {
      return await db
        .selectFrom("Reminder")
        .selectAll()
        .where("reminderDate", "<=", new Date())
        .where("reminderSent", "=", false)
        .execute();
    },

    async markReminderSent(id: number) {
      await db
        .updateTable("Reminder")
        .set({ reminderSent: true })
        .where("id", "=", id)
        .execute();
    },
  };
}
