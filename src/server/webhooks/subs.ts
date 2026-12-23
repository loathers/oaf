import { add, closestTo, format } from "date-fns";
import { roleMention, ThreadAutoArchiveDuration } from "discord.js";
import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import type { Context } from "../../context.ts";

export function determineIotmMonth(): Date {
  const today = new Date();

  return (
    closestTo(today, [
      add(today, { months: 1 }).setDate(1),
      new Date(today).setDate(1),
    ]) ?? today
  );
}

export function formatIotmMonth(month: Date): string {
  return format(month, "MMMM y");
}

export function subsRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (_req, res) => {
    const guild = await ctx.discord.guilds.fetch(ctx.config.GUILD_ID);
    const iotmChannel = guild?.channels.cache.get(ctx.config.IOTM_CHANNEL_ID);

    const today = new Date();
    if (today.getMonth() === 3 && today.getDate() === 1) {
      ctx.discord.parka = today;
    }

    if (!iotmChannel?.isTextBased()) {
      await ctx.discord.alert(
        "Someone has tried to hit a subs rolling webhook but the guild or iotm channel are incorrectly configured",
      );
      throw new Error("Something is configured wrong");
    }

    const subRollEmoji =
      guild.emojis.cache.find((e) => e.name === "subsRolling")?.toString() ??
      "";

    const month = determineIotmMonth();
    const monthLabel = formatIotmMonth(month);

    const message = await iotmChannel.send({
      content: `🚨${subRollEmoji} Attention ${roleMention(
        ctx.config.SUBSCRIBER_ROLE_ID,
      )}! This is an automated message to let you know that subscriptions are now rolling ${subRollEmoji}🚨

  Feel free to discuss spading and speed strats here in the main channel; speculation about farming strategy should be done in the thread.`,
      allowedMentions: {
        roles: [ctx.config.SUBSCRIBER_ROLE_ID],
      },
    });

    await message.startThread({
      name: `Farming Discussion for ${monthLabel} IotM`,
      autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek,
      reason: `to discuss & speculate about farming strategy for the ${monthLabel} IotM`,
    });

    await ctx.db.mrStore.upsertSubsRoll(month, new Date());

    return void res.status(StatusCodes.OK).json({ status: "Thanks Chris!" });
  });

  return router;
}
