import { type Response, Router } from "express";

import {
  getVerifiedPlayerIds,
  getVerifiedPlayers,
} from "../../../../clients/database/players.js";

export const verifiedRouter = Router();

export type VerifiedResponse = {
  players: Awaited<ReturnType<typeof getVerifiedPlayers>>;
};

verifiedRouter.get("/", async (_req, res: Response<VerifiedResponse>) => {
  const players = await getVerifiedPlayers();
  res.json({ players });
});

export const verifiedJsonRouter = Router();

verifiedJsonRouter.get("/", async (_req, res) => {
  const verified = await getVerifiedPlayerIds();
  return void res.set("Content-Type", "application/json").send(verified);
});
