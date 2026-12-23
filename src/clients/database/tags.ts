import type { Kysely } from "kysely";

import type { DB } from "./types.ts";

export function createTagsTable(db: Kysely<DB>) {
  return {
    async findTagByName(tag: string) {
      return await db
        .selectFrom("Tag")
        .selectAll()
        .where("tag", "=", tag)
        .executeTakeFirst();
    },

    async findTagByMessage(
      guildId: string,
      channelId: string,
      messageId: string,
    ) {
      return await db
        .selectFrom("Tag")
        .selectAll()
        .where("guildId", "=", guildId)
        .where("channelId", "=", channelId)
        .where("messageId", "=", messageId)
        .executeTakeFirst();
    },

    async getAllTagNames() {
      return (await db.selectFrom("Tag").select("tag").execute()).map(
        (r) => r.tag,
      );
    },

    async getAllTags() {
      return await db.selectFrom("Tag").selectAll().execute();
    },

    async deleteTag(tag: string) {
      await db.deleteFrom("Tag").where("tag", "=", tag).execute();
    },

    async replaceTag(
      existingTag: string | null,
      data: {
        tag: string;
        reason: string | null;
        messageId: string;
        channelId: string;
        guildId: string;
        createdBy: string;
      },
    ) {
      await db.transaction().execute(async (tx) => {
        if (existingTag) {
          await tx.deleteFrom("Tag").where("tag", "=", existingTag).execute();
        }
        await tx.insertInto("Tag").values(data).execute();
      });
    },
  };
}
