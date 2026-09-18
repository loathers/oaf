import { existsSync } from "node:fs";
import { z } from "zod";

const SNOWFLAKE_PATTERN = /[0-9]{17,64}/;
const snowflake = z.string().regex(SNOWFLAKE_PATTERN);

export const schema = z.object({
  // Generic
  DEBUG: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
  PORT: z.coerce.number().int().default(8080),

  // Credentials
  DATABASE_URL: z.string(),
  DISCORD_TOKEN: z.string(),
  CLIENT_ID: z.string(),
  GOOGLE_API_KEY: z.string().optional(),
  CUSTOM_SEARCH: z.string().optional(),
  MAFIA_CUSTOM_SEARCH: z.string().optional(),
  KOL_USER: z.string(),
  KOL_PASS: z.string(),
  GREENBOX_TOKEN: z.string(),

  // General guild info
  GUILD_ID: snowflake,
  ALERTS_CHANNEL_ID: snowflake,
  ANNOUNCEMENTS_CHANNEL_ID: snowflake,
  IOTM_CHANNEL_ID: snowflake,
  UNRESTRICTED_CHANNEL_ID: snowflake,
  BAN_ME_CHANNEL_ID: snowflake.optional(),

  // Subsrolling webhook
  SUBS_ROLLING_TOKEN: z.string(),

  // Samsara webhook
  SAMSARA_TOKEN: z.string(),

  // eggnet webhook
  EGGNET_TOKEN: z.string(),

  // /claim
  VERIFIED_ROLE_ID: snowflake,
  SALT: z.string(),

  // /role
  LISTENER_ROLE_ID: snowflake,
  NO_ALERTS_ROLE_ID: snowflake,
  SUBSCRIBER_ROLE_ID: snowflake,
  POLITICS_ROLE_ID: snowflake,

  // /status pings
  DUNGEON_MASTER_ROLE_ID: snowflake,
  DUNGEON_CHANNEL_ID: snowflake,

  // /tag
  EXTENDED_TEAM_ROLE_ID: snowflake,
  WHITELIST_ROLE_IDS: z
    .string()
    .regex(
      new RegExp(`${SNOWFLAKE_PATTERN.source}(,${SNOWFLAKE_PATTERN.source})*`),
    ),

  KENNY_MONITOR_EMAIL: z.string().optional(),
  KENNY_MONITOR_PASSWORD: z.string().optional(),

  // /raffle
  RAFFLE_CHANNEL_ID: snowflake,

  // Newsletter
  NEWSLETTER_CHANNEL_ID: snowflake,

  // Jousting (Time-Twitching Tower)
  JOUST_CHANNEL_ID: snowflake.optional(),

  // Starboard
  STARBOARD_CHANNEL_ID: snowflake.optional(),
  STARBOARD_THRESHOLD: z.coerce.number().int().default(5),
  STARBOARD_EXCLUDED_CHANNEL_IDS: z
    .string()
    .regex(
      new RegExp(`${SNOWFLAKE_PATTERN.source}(,${SNOWFLAKE_PATTERN.source})*`),
    )
    .optional(),

  // Piloted moderator notices
  MODERATOR_NOTICES_CHANNEL_ID: snowflake.optional(),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(): Config {
  if (existsSync(".env")) process.loadEnvFile();

  // An empty variable is as good as unset
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([, value]) => value !== ""),
  );

  const result = schema.safeParse(env);
  if (!result.success) {
    throw new Error(
      `Invalid or missing environment variables\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
