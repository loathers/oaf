import { db } from "./client.js";

export async function findRaffle(gameday: number) {
  return await db
    .selectFrom("Raffle")
    .selectAll()
    .where("gameday", "=", gameday)
    .executeTakeFirst();
}

export async function createRaffle(data: {
  gameday: number;
  firstPrize: number;
  secondPrize: number;
  messageId: string;
}) {
  await db.insertInto("Raffle").values(data).execute();
}

export async function getRafflesWithWinners() {
  const raffles = await db
    .selectFrom("Raffle")
    .selectAll()
    .orderBy("gameday", "desc")
    .execute();

  const wins = await db
    .selectFrom("RaffleWins")
    .innerJoin("Player", "Player.playerId", "RaffleWins.playerId")
    .selectAll("RaffleWins")
    .selectAll("Player")
    .execute();

  const winsByGameday = Map.groupBy(wins, (w) => w.gameday);

  return raffles.map((r) => ({
    ...r,
    winners: (winsByGameday.get(r.gameday) ?? []).map((w) => ({
      gameday: w.gameday,
      playerId: w.playerId,
      place: w.place,
      tickets: w.tickets,
      player: {
        playerId: w.playerId,
        playerName: w.playerName,
        accountCreationDate: w.accountCreationDate,
        doneWithSkills: w.doneWithSkills,
        brainiac: w.brainiac,
        discordId: w.discordId,
        latitude: w.latitude,
        longitude: w.longitude,
        thiccEntered: w.thiccEntered,
        thiccGifteeId: w.thiccGifteeId,
      },
    })),
  }));
}

export async function getRafflesForCsv() {
  const raffles = await db
    .selectFrom("Raffle")
    .selectAll()
    .orderBy("gameday", "asc")
    .execute();

  const wins = await db
    .selectFrom("RaffleWins")
    .innerJoin("Player", "Player.playerId", "RaffleWins.playerId")
    .select([
      "RaffleWins.gameday",
      "RaffleWins.place",
      "RaffleWins.tickets",
      "Player.playerId",
      "Player.playerName",
    ])
    .execute();

  const winsByGameday = Map.groupBy(wins, (w) => w.gameday);

  return raffles.map((r) => ({
    ...r,
    winners: (winsByGameday.get(r.gameday) ?? []).map((w) => ({
      place: w.place,
      tickets: w.tickets,
      player: { playerId: w.playerId, playerName: w.playerName },
    })),
  }));
}

export async function createRaffleWin(data: {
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
}

export async function getRafflesForGamedayRange(from: number, to: number) {
  const raffles = await db
    .selectFrom("Raffle")
    .selectAll()
    .where("gameday", ">=", from)
    .where("gameday", "<=", to)
    .orderBy("gameday", "asc")
    .execute();

  if (raffles.length === 0) return [];

  const gamedays = raffles.map((r) => r.gameday);

  const wins = await db
    .selectFrom("RaffleWins")
    .innerJoin("Player", "Player.playerId", "RaffleWins.playerId")
    .select([
      "RaffleWins.gameday",
      "RaffleWins.place",
      "RaffleWins.tickets",
      "Player.playerId",
      "Player.playerName",
    ])
    .where("RaffleWins.gameday", "in", gamedays)
    .execute();

  const winsByGameday = Map.groupBy(wins, (w) => w.gameday);

  return raffles.map((r) => ({
    ...r,
    winners: (winsByGameday.get(r.gameday) ?? []).map((w) => ({
      place: w.place,
      tickets: w.tickets,
      playerName: w.playerName,
      playerId: w.playerId,
    })),
  }));
}
