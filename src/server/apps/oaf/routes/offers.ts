import { type Response, Router } from "express";
import { getAllOffersWithBuyers } from "../../../../clients/database/offers.js";
import { dataOfLoathingClient } from "../../../../clients/dataOfLoathing.js";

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
  const offers = await getAllOffersWithBuyers();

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
