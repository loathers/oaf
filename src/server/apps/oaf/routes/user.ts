import { type Response, Router } from "express";
import * as z from "zod";

import { discordClient } from "../../../../clients/discord.js";

export const userRouter = Router();

const querySchema = z.object({ id: z.string() });

export type UserResponse = {
  user: { name: string; avatar: string } | null;
};

userRouter.get("/", async (req, res: Response<UserResponse>) => {
  const { id } = querySchema.parse(req.query);

  try {
    const user = await discordClient.users.fetch(id);

    res.json({
      user: { name: user.username, avatar: user.displayAvatarURL() },
    });
  } catch {
    res.json({ user: null });
  }
});
