import { type Duration, differenceInMinutes, milliseconds } from "date-fns";
import { blockQuote, ThreadAutoArchiveDuration } from "discord.js";
import { dedent } from "ts-dedent";
import type { Context } from "../context.ts";

const CHECK_DURATION: Duration = { seconds: 10 };

async function announceParka(ctx: Context) {
  const announcementChannel = ctx.discord.guild?.channels.cache.get(
    ctx.config.ANNOUNCEMENTS_CHANNEL_ID,
  );

  if (!announcementChannel?.isTextBased()) {
    await ctx.discord.alert("No valid announcement channel");
    return;
  }

  const message = await announcementChannel.send({
    content: dedent`
      New announcement posted to KoL chat!
      ${blockQuote(
        "A new announcement has been posted: Welcome to the Jurassic Parka, which is April's Item-of-the-Month and now available in Mr. Store.",
      )}
    `,
  });

  return void (await message.startThread({
    name: `Discussion for announcement`,
    autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek,
  }));
}

async function checkAnnounceParka(ctx: Context) {
  if (!ctx.discord.parka) return;
  if (differenceInMinutes(new Date(), ctx.discord.parka) >= 30) {
    ctx.discord.parka = null;
    return await announceParka(ctx);
  }
}

export function init(ctx: Context) {
  ctx.scheduler.every("parka prank", milliseconds(CHECK_DURATION), () =>
    checkAnnounceParka(ctx),
  );
}
