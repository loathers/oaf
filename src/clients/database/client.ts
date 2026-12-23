import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { config } from "../../config.ts";
import type { DB } from "./types.ts";

function getConnectionString() {
  const url = new URL(config.DATABASE_URL);

  if (!url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", "30");
  }
  if (!url.searchParams.has("pool_timeout")) {
    url.searchParams.set("pool_timeout", "30");
  }

  return url.toString();
}

const pool = new pg.Pool({
  connectionString: getConnectionString(),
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

export const db = new Kysely<DB>({
  dialect: new PostgresDialect({ pool }),
});
