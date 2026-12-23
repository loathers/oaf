import { blockQuote, ThreadAutoArchiveDuration } from "discord.js";
import type { ChatMessage } from "kol.js/domains/ChatMailbox";
import { dedent } from "ts-dedent";
import type { Context } from "../context.ts";

function isAnnouncement(message: ChatMessage) {
  return !/^(The system will go down for nightly maintenance in \d+ minutes?|Rollover is over).$/.test(
    message.msg,
  );
}

function isUpdatesMessage(message: ChatMessage) {
  return (
    message.msg ===
    "A new update has been posted. Use the /updates command to read it."
  );
}

function listenForAnnouncements(ctx: Context) {
  ctx.kol.on("system", (systemMessage) => {
    void (async () => {
      if (!isAnnouncement(systemMessage)) return;

      const announcement = isUpdatesMessage(systemMessage)
        ? (await ctx.kol.chat.getUpdates())[0]
        : systemMessage.msg;

      const guild = await ctx.discord.guilds.fetch(ctx.config.GUILD_ID);
      const announcementChannel = guild?.channels.cache.get(
        ctx.config.ANNOUNCEMENTS_CHANNEL_ID,
      );

      if (!announcementChannel?.isTextBased()) {
        await ctx.discord.alert("No valid announcement channel");
        return;
      }

      const message = await announcementChannel.send({
        content: dedent`
          New announcement posted to KoL chat!
          ${blockQuote(announcement)}
        `,
      });

      await message.startThread({
        name: `Discussion for announcement`,
        autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek,
      });
    })();
  });
}

export function init(ctx: Context) {
  listenForAnnouncements(ctx);
}
