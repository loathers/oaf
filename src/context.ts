import { createDatabase, type Database } from "./clients/database/client.ts";
import { DataOfLoathingClient } from "./clients/dataOfLoathing.ts";
import { DiscordClient } from "./clients/discord.ts";
import { GreenboxClient } from "./clients/greenbox.ts";
import { KolClient } from "./clients/kol.ts";
import { SnapshotClient } from "./clients/snapshot.ts";
import { WikiClient } from "./clients/wiki.ts";
import type { Config } from "./config.ts";
import { Scheduler } from "./utils/scheduler.ts";

/** Everything commands, features and routes need from outside themselves */
export type Context = {
  config: Config;
  db: Database;
  discord: DiscordClient;
  kol: KolClient;
  dol: DataOfLoathingClient;
  wiki: WikiClient;
  greenbox: GreenboxClient;
  snapshot: SnapshotClient;
  scheduler: Scheduler;
};

export function createContext(config: Config): Context {
  const kol = new KolClient(config.KOL_USER, config.KOL_PASS);
  const wiki = new WikiClient();
  const discord = new DiscordClient({
    clientId: config.CLIENT_ID,
    token: config.DISCORD_TOKEN,
    alertsChannelId: config.ALERTS_CHANNEL_ID,
    guildId: config.GUILD_ID,
    debug: config.DEBUG,
  });

  return {
    config,
    db: createDatabase(config.DATABASE_URL),
    discord,
    kol,
    dol: new DataOfLoathingClient(kol, wiki),
    wiki,
    greenbox: new GreenboxClient(config.GREENBOX_TOKEN),
    snapshot: new SnapshotClient(),
    scheduler: new Scheduler({
      alert: (content, interaction, error) =>
        discord.alert(content, interaction, error),
      isRollover: () => kol.isRollover(),
    }),
  };
}
