import { type Duration, milliseconds, sub } from "date-fns";
import { DiscordAPIError, userMention } from "discord.js";
import { dedent } from "ts-dedent";
import type { Context } from "../context.ts";

const CHECK_DURATION: Duration = { seconds: 10 };

async function clearOldReminders(ctx: Context) {
  const count = await ctx.db.reminders.deleteOldSentReminders(
    sub(new Date(), { days: 30 }),
  );
  if (count > 0) {
    await ctx.discord.alert(`Cleared ${count} old sent reminder(s)`);
  }
}

async function checkReminders(ctx: Context) {
  let reminders: Awaited<ReturnType<typeof ctx.db.reminders.getDueReminders>>;
  try {
    reminders = await ctx.db.reminders.getDueReminders();
  } catch {
    // Database temporarily unavailable, will retry on next interval
    return;
  }

  for (const reminder of reminders) {
    try {
      const user = await ctx.discord.users.fetch(reminder.userId);
      const channel = reminder.guildId
        ? await ctx.discord.channels.fetch(reminder.channelId)
        : await user.createDM();

      if (!channel?.isSendable()) {
        await ctx.discord.alert(
          `Skipping reminder #${reminder.id} for ${userMention(
            user.id,
          )} due to unknown channel or cannot be posted in ${reminder.channelId}`,
        );
        continue;
      }

      const reply = reminder.interactionReplyId
        ? { messageReference: reminder.interactionReplyId }
        : undefined;

      await channel.send({
        content: userMention(reminder.userId),
        embeds: [{ title: "⏰⏰⏰", description: reminder.messageContents }],
        allowedMentions: {
          users: [reminder.userId],
        },
        reply,
      });
    } catch (error) {
      if (!(error instanceof DiscordAPIError)) throw error;
      await ctx.discord.alert(
        dedent`
          Could not action reminder #${reminder.id}.
          It will be marked as sent so that we don't keep retrying.
          Maybe fix and unmark it as sent so that it gets sent before it's cleaned up?
        `,
        undefined,
        error,
      );
    }

    await ctx.db.reminders.markReminderSent(reminder.id);
  }
}

export async function init(ctx: Context) {
  await clearOldReminders(ctx);
  ctx.scheduler.every("reminders", milliseconds(CHECK_DURATION), () =>
    checkReminders(ctx),
  );
}
