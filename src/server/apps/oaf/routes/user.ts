import { type Response, Router } from "express";
import * as z from "zod";
import type { Context } from "../../../../context.ts";

const querySchema = z.object({ id: z.string() });

export type UserResponse = {
  user: { name: string; avatar: string } | null;
};

export function userRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (req, res: Response<UserResponse>) => {
    const { id } = querySchema.parse(req.query);

    try {
      const user = await ctx.discord.users.fetch(id);

      res.json({
        user: { name: user.username, avatar: user.displayAvatarURL() },
      });
    } catch {
      res.json({ user: null });
    }
  });

  return router;
}
