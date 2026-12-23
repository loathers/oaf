import type { Kysely } from "kysely";

import type { DB } from "./types.ts";

export function createRaidsTable(db: Kysely<DB>) {
  return {
    async getParsedRaidIds() {
      return (await db.selectFrom("Raid").select("id").execute()).map(
        (r) => r.id,
      );
    },

    async createRaidsWithParticipation(
      raids: {
        id: number;
        clanId: number;
        participation: {
          playerId: number;
          playerName: string;
          skills: number;
          kills: number;
        }[];
      }[],
    ) {
      await db.transaction().execute(async (tx) => {
        for (const raid of raids) {
          await tx
            .insertInto("Raid")
            .values({ id: raid.id, clanId: raid.clanId })
            .execute();

          for (const p of raid.participation) {
            await tx
              .insertInto("Player")
              .values({ playerId: p.playerId, playerName: p.playerName })
              .onConflict((oc) => oc.column("playerId").doNothing())
              .execute();

            await tx
              .insertInto("RaidParticipation")
              .values({
                raidId: raid.id,
                playerId: p.playerId,
                skills: p.skills,
                kills: p.kills,
              })
              .execute();
          }
        }
      });
    },
  };
}
