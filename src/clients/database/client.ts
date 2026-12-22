import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { config } from "../../config.js";
import type { DB } from "./types.js";

function getConnectionString() {
  if (!config.DATABASE_URL) return undefined;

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

// Handle idle client errors gracefully - the pool replaces dead connections automatically
pool.on("error", (err) => {
  console.error("Database pool error (connection will be replaced):", err);
});

export const db = new Kysely<DB>({
  dialect: new PostgresDialect({ pool }),
});
