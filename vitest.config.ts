import { defineConfig } from "vitest/config";

const SNOWFLAKE = "100000000000000000";

// Placeholders so src/config.ts parses; tests that need a value mock it
const env = {
  DATABASE_URL: "postgres://placeholder/oaf",
  DISCORD_TOKEN: "placeholder",
  CLIENT_ID: "placeholder",
  KOL_USER: "placeholder",
  KOL_PASS: "placeholder",
  GREENBOX_TOKEN: "placeholder",
  GUILD_ID: SNOWFLAKE,
  ALERTS_CHANNEL_ID: SNOWFLAKE,
  ANNOUNCEMENTS_CHANNEL_ID: SNOWFLAKE,
  IOTM_CHANNEL_ID: SNOWFLAKE,
  UNRESTRICTED_CHANNEL_ID: SNOWFLAKE,
  SUBS_ROLLING_TOKEN: "placeholder",
  SAMSARA_TOKEN: "placeholder",
  EGGNET_TOKEN: "placeholder",
  VERIFIED_ROLE_ID: SNOWFLAKE,
  SALT: "placeholder",
  LISTENER_ROLE_ID: SNOWFLAKE,
  NO_ALERTS_ROLE_ID: SNOWFLAKE,
  SUBSCRIBER_ROLE_ID: SNOWFLAKE,
  POLITICS_ROLE_ID: SNOWFLAKE,
  DUNGEON_MASTER_ROLE_ID: SNOWFLAKE,
  DUNGEON_CHANNEL_ID: SNOWFLAKE,
  EXTENDED_TEAM_ROLE_ID: SNOWFLAKE,
  WHITELIST_ROLE_IDS: SNOWFLAKE,
  RAFFLE_CHANNEL_ID: SNOWFLAKE,
  NEWSLETTER_CHANNEL_ID: SNOWFLAKE,
};

export default defineConfig({
  test: {
    env,
    clearMocks: true,
    coverage: {
      provider: "v8",
      reporter: ["lcov"],
    },
  },
});
