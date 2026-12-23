import { bold, hyperlink } from "discord.js";
import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import * as z from "zod";
import type { Context } from "../../context.ts";
import { titleCase } from "../../utils/general.ts";

const boardSchema = z.object({
  value: z.string(),
  label: z.string(),
});

const bodySchema = z.object({
  player: z.object({
    name: z.string(),
    id: z.number(),
  }),
  days: z.number(),
  turns: z.number(),
  lifestyle: z.string(),
  pathName: z.string(),
  board: boardSchema.nullish(),
  url: z.url().optional(),
});

export function formatRecord({
  lifestyle,
  pathName,
  board,
  url,
}: Pick<
  z.infer<typeof bodySchema>,
  "lifestyle" | "pathName" | "board" | "url"
>) {
  const path = pathName === "None" ? "No Path" : pathName;
  const record = bold(
    `${titleCase(lifestyle)} ${board ? `${path} (${board.label})` : path}`,
  );
  return url ? hyperlink(record, url) : record;
}

export function samsaraRouter(ctx: Context) {
  const router = Router();

  router.post("/", async (req, res) => {
    const body = bodySchema.parse(req.body);
    const { player, turns, days } = body;
    const guild = await ctx.discord.guilds.fetch(ctx.config.GUILD_ID);
    const unrestrictedChannel = guild?.channels.cache.get(
      ctx.config.UNRESTRICTED_CHANNEL_ID,
    );

    if (!unrestrictedChannel?.isTextBased()) {
      await ctx.discord.alert(
        "Someone has tried to hit a Samsara webhook but the guild or unrestricted channel are incorrectly configured",
      );
      throw new Error("Something is configured wrong");
    }

    const goldStarEmoji =
      guild.emojis.cache.find((e) => e.name === "goldstar")?.toString() ?? "";

    await unrestrictedChannel.send({
      content: `🚨${goldStarEmoji} ${player.name} (#${player.id}) has achieved the best ${formatRecord(body)} with ${days}/${turns}.`,
    });

    return void res.status(StatusCodes.OK).json({ success: "true" });
  });

  return router;
}
