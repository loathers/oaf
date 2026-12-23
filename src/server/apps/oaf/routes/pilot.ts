import {
  Colors,
  EmbedBuilder,
  type Message,
  type MessageCreateOptions,
  messageLink,
} from "discord.js";
import { type Response, Router } from "express";
import * as z from "zod";
import type { Context } from "../../../../context.ts";
import type { ApiError } from "../../../../utils/json.ts";

export function buildPilotMessage(
  content: string,
  moderatorNotice?: boolean,
): MessageCreateOptions {
  if (!moderatorNotice) return { content };
  return {
    embeds: [
      new EmbedBuilder()
        .setTitle("Moderator Notice")
        .setDescription(content)
        .setColor(Colors.Green),
    ],
  };
}

async function fetchSendableChannel(ctx: Context, channelId: string) {
  const channel = await ctx.discord.channels.fetch(channelId);
  if (!channel?.isSendable()) throw new Error("Invalid channel");
  return channel;
}

async function fetchReplyTarget(ctx: Context, link: string) {
  const { pathname } = new URL(link);
  const [, , guildId, channelId, messageId] = pathname.split("/");
  if (guildId !== ctx.discord.guild?.id) throw new Error("Outside of guild");
  const channel = await ctx.discord.channels.fetch(channelId);
  if (!channel?.isTextBased()) throw new Error("Invalid channel");
  return await channel.messages.fetch(messageId);
}

async function crosspostModeratorNotice(ctx: Context, message: Message) {
  const channelId = ctx.config.MODERATOR_NOTICES_CHANNEL_ID;
  if (!channelId) throw new Error("No notices channel configured");
  await message.forward(await fetchSendableChannel(ctx, channelId));
}

export type PilotOptionsResponse = {
  channels: { name: string; id: string }[];
  emoji: { name: string | null; id: string; url: string }[];
};

const pilotRequestSchema = z.object({
  channelId: z.string().min(1),
  content: z.string().min(1),
  reply: z.string().optional(),
  moderatorNotice: z.boolean().optional(),
});

export type PilotRequest = z.input<typeof pilotRequestSchema>;

export type PilotResponse = { success: boolean; warning?: string };

export function pilotRouter(ctx: Context) {
  const router = Router();

  router.get("/", (_req, res: Response<PilotOptionsResponse>) => {
    const guild = ctx.discord.guild;

    const channels = guild
      ? [...guild.channels.cache.values()]
          .filter((c) => c.isTextBased())
          .map((c) => ({ name: c.name, id: c.id }))
      : [];

    const emoji = guild
      ? [...guild.emojis.cache.values()].map((e) => ({
          name: e.name,
          id: e.id,
          url: e.imageURL(),
        }))
      : [];

    res.json({ channels, emoji });
  });

  router.post("/", async (req, res: Response<PilotResponse | ApiError>) => {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { channelId, content, reply, moderatorNotice } =
      pilotRequestSchema.parse(req.body);

    const payload = buildPilotMessage(content, moderatorNotice);

    try {
      let message: Message;

      if (reply) {
        const replyee = await fetchReplyTarget(ctx, reply);
        message = await replyee.reply(payload);
      } else {
        const channel = await fetchSendableChannel(ctx, channelId);
        message = await channel.send(payload);
      }

      await ctx.discord.alert(
        `${user.name} made me say ${messageLink(message.channelId, message.id)}`,
      );

      if (moderatorNotice) {
        try {
          await crosspostModeratorNotice(ctx, message);
        } catch (error) {
          await ctx.discord.alert(
            "Failed to crosspost a moderator notice",
            undefined,
            error,
          );
          res.json({
            success: true,
            warning: "Sent, but could not crosspost to the notices channel",
          });
          return;
        }
      }

      res.json({ success: true });
    } catch {
      res.json({ success: false });
    }
  });

  return router;
}
