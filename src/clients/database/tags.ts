import { db } from "./client.js";

export async function findTagByName(tag: string) {
  return await db
    .selectFrom("Tag")
    .selectAll()
    .where("tag", "=", tag)
    .executeTakeFirst();
}

export async function findTagByMessage(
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
}

export async function getAllTagNames() {
  return (await db.selectFrom("Tag").select("tag").execute()).map((r) => r.tag);
}

export async function getAllTags() {
  return await db.selectFrom("Tag").selectAll().execute();
}

export async function deleteTag(tag: string) {
  await db.deleteFrom("Tag").where("tag", "=", tag).execute();
}

export async function replaceTag(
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
}
