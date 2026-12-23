import { type Response, Router } from "express";
import { database } from "../../../../clients/database/client.ts";

export const verifiedRouter = Router();

export type VerifiedResponse = {
  players: Awaited<ReturnType<typeof database.players.getVerifiedPlayers>>;
};

verifiedRouter.get("/", async (_req, res: Response<VerifiedResponse>) => {
  const players = await database.players.getVerifiedPlayers();
  res.json({ players });
});

export const verifiedJsonRouter = Router();

verifiedJsonRouter.get("/", async (_req, res) => {
  const verified = await database.players.getVerifiedPlayerIds();
  return void res.set("Content-Type", "application/json").send(verified);
});
