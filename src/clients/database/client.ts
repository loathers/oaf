import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { config } from "../../config.ts";
import { createDailiesTable } from "./dailies.ts";
import { createFlowersTable } from "./flowers.ts";
import { createMrStoreTable } from "./mrStore.ts";
import { createOffersTable } from "./offers.ts";
import { createPlayersTable } from "./players.ts";
import { createPvpTable } from "./pvp.ts";
import { createRafflesTable } from "./raffles.ts";
import { createRaidsTable } from "./raids.ts";
import { createRemindersTable } from "./reminders.ts";
import { createSettingsTable } from "./settings.ts";
import { createTagsTable } from "./tags.ts";
import type { DB } from "./types.ts";

function withTimeouts(connectionString: string) {
  const url = new URL(connectionString);

  if (!url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", "30");
  }
  if (!url.searchParams.has("pool_timeout")) {
    url.searchParams.set("pool_timeout", "30");
  }

  return url.toString();
}

export function createDatabase(connectionString: string) {
  const pool = new pg.Pool({
    connectionString: withTimeouts(connectionString),
  });

  // The pool only listens for errors on idle clients. One that drops while
  // checked out would otherwise throw from an unhandled "error" event; its
  // queries are already rejected and the pool replaces it on release.
  pool.on("connect", (client) => {
    client.on("error", (err) => {
      console.error("Database connection lost:", err);
    });
  });

  pool.on("error", (err) => {
    console.error("Database pool error (connection will be replaced):", err);
  });

  const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });

  return {
    kysely: db,
    dailies: createDailiesTable(db),
    flowers: createFlowersTable(db),
    mrStore: createMrStoreTable(db),
    offers: createOffersTable(db),
    players: createPlayersTable(db),
    pvp: createPvpTable(db),
    raffles: createRafflesTable(db),
    raids: createRaidsTable(db),
    reminders: createRemindersTable(db),
    settings: createSettingsTable(db),
    tags: createTagsTable(db),
  };
}

export type Database = ReturnType<typeof createDatabase>;

export const database = createDatabase(config.DATABASE_URL);
