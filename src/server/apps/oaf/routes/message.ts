import { type Response, Router } from "express";
import * as z from "zod";

import { discordClient } from "../../../../clients/discord.ts";

export const messageRouter = Router();

const querySchema = z.object({
  guildId: z.string(),
  channelId: z.string(),
  messageId: z.string(),
});

export type MessageResponse = {
  message: {
    authorName: string;
    authorAvatar: string;
    content: string;
    createdAt: Date;
  } | null;
};

messageRouter.get("/", async (req, res: Response<MessageResponse>) => {
  const { guildId, channelId, messageId } = querySchema.parse(req.query);

  try {
    const guild = await discordClient.guilds.fetch(guildId);
    const channel = await guild.channels.fetch(channelId);

    if (!channel?.isTextBased()) {
      res.json({ message: null });
      return;
    }

    const message = await channel.messages.fetch(messageId);

    res.json({
      message: {
        authorName: message.author.username,
        authorAvatar: message.author.displayAvatarURL(),
        content: message.content,
        createdAt: message.createdAt,
      },
    });
  } catch {
    res.json({ message: null });
  }
});
