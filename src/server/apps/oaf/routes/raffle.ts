import { type Response, Router } from "express";
import type { Database } from "../../../../clients/database/client.ts";
import type { Context } from "../../../../context.ts";

function arrayToCsv<T extends object>(data: T[], headers: (keyof T)[]): string {
  const headerRow = headers.join(",");
  const rows = data.map((item) =>
    headers.map((header) => JSON.stringify(item[header] ?? "")).join(","),
  );
  return [headerRow, ...rows].join("\n");
}

export type RaffleResponse = {
  raffles: Awaited<ReturnType<Database["raffles"]["getRafflesWithWinners"]>>;
};

export function raffleRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (_req, res: Response<RaffleResponse>) => {
    const raffles = await ctx.db.raffles.getRafflesWithWinners();
    res.json({ raffles });
  });

  return router;
}

export function raffleCsvRouter(ctx: Context) {
  const router = Router();

  router.get("/", async (_req, res) => {
    const raffles = (await ctx.db.raffles.getRafflesWithWinners("asc")).map(
      ({ winners, ...r }) => {
        const firstPrize = ctx.dol.findItemById(r.firstPrize);
        const secondPrize = ctx.dol.findItemById(r.secondPrize);
        const firstWinner = winners.find((w) => w.place === 1);
        const secondWinners = winners.filter((w) => w.place === 2);
        return {
          ...r,
          firstPrize: firstPrize?.name ?? `Unknown item #${r.firstPrize}`,
          secondPrize: secondPrize?.name ?? `Unknown item #${r.secondPrize}`,
          firstPlaceWinner: firstWinner
            ? `${firstWinner.playerName} (#${firstWinner.playerId})`
            : "",
          firstPlaceWinnerTickets: firstWinner ? firstWinner.tickets : "",
          ...secondWinners.reduce<
            Partial<
              Record<`secondPlaceWinner${1 | 2 | 3}`, string> &
                Record<`secondPlaceWinner${1 | 2 | 3}Tickets`, number>
            >
          >((acc, w, i) => {
            // Only three second-place columns exist in the CSV
            const place = (i + 1) as 1 | 2 | 3;
            acc[`secondPlaceWinner${place}`] =
              `${w.playerName} (#${w.playerId})`;
            acc[`secondPlaceWinner${place}Tickets`] = w.tickets;
            return acc;
          }, {}),
        };
      },
    );

    return void res
      .set("Content-Type", "text/csv")
      .send(
        arrayToCsv(raffles, [
          "gameday",
          "firstPrize",
          "firstPlaceWinner",
          "firstPlaceWinnerTickets",
          "secondPrize",
          "secondPlaceWinner1",
          "secondPlaceWinner1Tickets",
          "secondPlaceWinner2",
          "secondPlaceWinner2Tickets",
          "secondPlaceWinner3",
          "secondPlaceWinner3Tickets",
        ]),
      );
  });

  return router;
}
