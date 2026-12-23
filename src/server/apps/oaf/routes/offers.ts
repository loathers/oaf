import { type Response, Router } from "express";
import type { Context } from "../../../../context.ts";

export type OffersResponse = {
  offers: {
    itemId: number;
    itemName: string;
    price: number;
    buyer: { playerId: number; playerName: string };
  }[];
};

export function offersRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (_req, res: Response<OffersResponse>) => {
    const offers = await ctx.db.offers.getAllOffersWithBuyers();

    res.json({
      offers: offers.map((o) => ({
        itemId: o.itemId,
        price: Number(o.price),
        itemName: ctx.dol.findItemById(o.itemId)?.name ?? "Unknown",
        buyer: {
          playerId: o.playerId,
          playerName: o.playerName,
        },
      })),
    });
  });

  return router;
}
