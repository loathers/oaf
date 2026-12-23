import { type Response, Router } from "express";
import { database } from "../../../../clients/database/client.ts";
import { dataOfLoathingClient } from "../../../../clients/dataOfLoathing.ts";

export const offersRouter = Router();

export type OffersResponse = {
  offers: {
    itemId: number;
    itemName: string;
    price: number;
    buyer: { playerId: number; playerName: string };
  }[];
};

offersRouter.get("/", async (_req, res: Response<OffersResponse>) => {
  const offers = await database.offers.getAllOffersWithBuyers();

  res.json({
    offers: offers.map((o) => ({
      itemId: o.itemId,
      price: Number(o.price),
      itemName: dataOfLoathingClient.findItemById(o.itemId)?.name ?? "Unknown",
      buyer: {
        playerId: o.playerId,
        playerName: o.playerName,
      },
    })),
  });
});
