import { type Response, Router } from "express";
import type { Database } from "../../../../clients/database/client.ts";
import type { Context } from "../../../../context.ts";

export type VerifiedResponse = {
  players: Awaited<ReturnType<Database["players"]["getVerifiedPlayers"]>>;
};

export function verifiedRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (_req, res: Response<VerifiedResponse>) => {
    const players = await ctx.db.players.getVerifiedPlayers();
    res.json({ players });
  });

  return router;
}

export function verifiedJsonRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (_req, res) => {
    const verified = await ctx.db.players.getVerifiedPlayerIds();
    return void res.set("Content-Type", "application/json").send(verified);
  });

  return router;
}
