import { type Kysely, type NotNull, sql } from "kysely";
import { jsonArrayFrom } from "kysely/helpers/postgres";

import type { DB, Player } from "./types.ts";

export function createPlayersTable(db: Kysely<DB>) {
  return {
    async getVerifiedPlayers() {
      return await db
        .selectFrom("Player")
        .selectAll()
        .where("discordId", "is not", null)
        .$narrowType<{ discordId: NotNull }>()
        .execute();
    },

    async getVerifiedPlayerIds() {
      return (
        await db
          .selectFrom("Player")
          .select("playerId")
          .where("discordId", "is not", null)
          .execute()
      ).map((r) => r.playerId);
    },

    async findPlayerByDiscordId(discordId: string) {
      return await db
        .selectFrom("Player")
        .selectAll()
        .where("discordId", "=", discordId)
        .executeTakeFirst();
    },

    async findPlayerWithRaffleWins(where: {
      playerId?: number;
      discordId?: string;
    }) {
      let query = db
        .selectFrom("Player")
        .selectAll("Player")
        .select((eb) =>
          jsonArrayFrom(
            eb
              .selectFrom("RaffleWins")
              .select([
                "RaffleWins.gameday",
                "RaffleWins.playerId",
                "RaffleWins.place",
                "RaffleWins.tickets",
              ])
              .whereRef("RaffleWins.playerId", "=", "Player.playerId"),
          ).as("raffleWins"),
        );

      if (where.playerId !== undefined) {
        query = query.where("Player.playerId", "=", where.playerId);
      }
      if (where.discordId !== undefined) {
        query = query.where("Player.discordId", "=", where.discordId);
      }

      return (await query.executeTakeFirst()) ?? null;
    },

    async clearDiscordId(discordId: string) {
      const result = await db
        .updateTable("Player")
        .set({ discordId: null })
        .where("discordId", "=", discordId)
        .executeTakeFirst();
      return Number(result.numUpdatedRows);
    },

    async setPlayerDiscordId(playerId: number, discordId: null | string) {
      await db
        .updateTable("Player")
        .set({ discordId })
        .where("playerId", "=", playerId)
        .execute();
    },

    async claimPlayer(
      playerId: number,
      playerName: string,
      discordId: string,
      accountCreationDate?: Date | null,
    ) {
      await db
        .insertInto("Player")
        .values({
          playerId,
          playerName,
          discordId,
          accountCreationDate: accountCreationDate ?? null,
        })
        .onConflict((oc) =>
          oc.column("playerId").doUpdateSet({
            discordId,
            playerName,
            accountCreationDate: accountCreationDate ?? null,
          }),
        )
        .execute();
    },

    async upsertPlayerInfo(
      playerId: number,
      playerName: string,
      accountCreationDate?: Date | null,
    ) {
      await db
        .insertInto("Player")
        .values({
          playerId,
          playerName,
          accountCreationDate: accountCreationDate ?? null,
        })
        .onConflict((oc) =>
          oc.column("playerId").doUpdateSet({
            playerName,
            accountCreationDate: accountCreationDate ?? null,
          }),
        )
        .execute();
    },

    async setPlayerDoneWithSkills(
      playerId: number,
      playerName: string,
      doneWithSkills: boolean,
    ) {
      await db
        .insertInto("Player")
        .values({ playerId, playerName, doneWithSkills })
        .onConflict((oc) =>
          oc.column("playerId").doUpdateSet({ doneWithSkills }),
        )
        .execute();
    },

    async setPlayerBrainiac(
      playerId: number,
      playerName: string,
      brainiac: boolean,
    ) {
      await db
        .insertInto("Player")
        .values({ playerId, playerName, brainiac })
        .onConflict((oc) => oc.column("playerId").doUpdateSet({ brainiac }))
        .execute();
    },

    async getPlayersEligibleForBrains() {
      return await db
        .selectFrom("Player")
        .selectAll()
        .where((eb) =>
          eb.or([
            eb("brainiac", "=", true),
            eb.exists(
              eb
                .selectFrom("RaidParticipation")
                .select(sql.lit(1).as("one"))
                .whereRef("RaidParticipation.playerId", "=", "Player.playerId")
                .where("RaidParticipation.skills", ">", 0),
            ),
          ]),
        )
        .execute();
    },

    async getPlayersByIdsWithDiscord(playerIds: number[]) {
      if (playerIds.length === 0) return [];
      return await db
        .selectFrom("Player")
        .selectAll()
        .where("playerId", "in", playerIds)
        .where("discordId", "is not", null)
        .execute();
    },

    async getPlayersWithRaidParticipation() {
      const players = await db
        .selectFrom("Player")
        .select(["playerId", "playerName", "discordId", "doneWithSkills"])
        .execute();

      const participation = await db
        .selectFrom("RaidParticipation")
        .selectAll()
        .execute();

      return { players, participation };
    },

    async getMapPositions() {
      return await db
        .selectFrom("Player")
        .select(["latitude", "longitude"])
        .where("latitude", "is not", null)
        .where("longitude", "is not", null)
        .$narrowType<{ latitude: NotNull; longitude: NotNull }>()
        .execute();
    },

    async updatePlayersByDiscordId(
      discordId: string,
      data: Partial<
        Pick<Player, "discordId" | "thiccEntered" | "latitude" | "longitude">
      >,
    ) {
      const result = await db
        .updateTable("Player")
        .set(data)
        .where("discordId", "=", discordId)
        .executeTakeFirst();
      return Number(result.numUpdatedRows);
    },

    async updatePlayerName(playerId: number, name: string) {
      await db
        .updateTable("Player")
        .set({ playerName: name })
        .where("playerId", "=", playerId)
        .execute();
    },

    async batchUpdatePlayerNames(
      updates: { playerId: number; name: string }[],
    ) {
      if (updates.length === 0) return;
      await db.transaction().execute(async (tx) => {
        for (const { playerId, name } of updates) {
          await tx
            .updateTable("Player")
            .set({ playerName: name })
            .where("playerId", "=", playerId)
            .execute();
        }
      });
    },

    async getBirthdays() {
      return await db
        .selectFrom("Player")
        .selectAll()
        .where("discordId", "is not", null)
        .where(
          sql`EXTRACT(MONTH FROM "accountCreationDate")`,
          "=",
          sql`EXTRACT(MONTH FROM CURRENT_DATE)`,
        )
        .where(
          sql`EXTRACT(DAY FROM "accountCreationDate")`,
          "=",
          sql`EXTRACT(DAY FROM CURRENT_DATE)`,
        )
        .$narrowType<{ accountCreationDate: NotNull }>()
        .execute();
    },
  };
}
