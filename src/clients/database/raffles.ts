import type { ExpressionBuilder, Kysely } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";

import type { DB } from "./types.ts";

function winners(eb: ExpressionBuilder<DB, "Raffle">) {
  return jsonArrayFrom(
    eb
      .selectFrom("RaffleWins")
      .innerJoin("Player", "Player.playerId", "RaffleWins.playerId")
      .select([
        "RaffleWins.place",
        "RaffleWins.tickets",
        "Player.playerId",
        "Player.playerName",
        "Player.discordId",
      ])
      .whereRef("RaffleWins.gameday", "=", "Raffle.gameday")
      .orderBy("RaffleWins.place"),
  ).as("winners");
}

export function createRafflesTable(db: Kysely<DB>) {
  return {
    async findRaffle(gameday: number) {
      return await db
        .selectFrom("Raffle")
        .selectAll()
        .where("gameday", "=", gameday)
        .executeTakeFirst();
    },

    async createRaffle(data: {
      gameday: number;
      firstPrize: number;
      secondPrize: number;
      messageId: string;
    }) {
      await db.insertInto("Raffle").values(data).execute();
    },

    async getRafflesWithWinners(order: "asc" | "desc" = "desc") {
      return await db
        .selectFrom("Raffle")
        .selectAll()
        .select(winners)
        .orderBy("gameday", order)
        .execute();
    },

    async createRaffleWin(data: {
      gameday: number;
      firstPrize: number;
      secondPrize: number;
      playerId: number;
      playerName: string;
      tickets: number;
      place: number;
    }) {
      await db.transaction().execute(async (tx) => {
        await tx
          .insertInto("Raffle")
          .values({
            gameday: data.gameday,
            firstPrize: data.firstPrize,
            secondPrize: data.secondPrize,
            messageId: "",
          })
          .onConflict((oc) => oc.column("gameday").doNothing())
          .execute();

        await tx
          .insertInto("Player")
          .values({
            playerId: data.playerId,
            playerName: data.playerName,
          })
          .onConflict((oc) => oc.column("playerId").doNothing())
          .execute();

        await tx
          .insertInto("RaffleWins")
          .values({
            gameday: data.gameday,
            playerId: data.playerId,
            tickets: data.tickets,
            place: data.place,
          })
          .execute();
      });
    },

    async getRafflesForGamedayRange(from: number, to: number) {
      return await db
        .selectFrom("Raffle")
        .selectAll()
        .select(winners)
        .where("gameday", ">=", from)
        .where("gameday", "<=", to)
        .orderBy("gameday", "asc")
        .execute();
    },
  };
}
