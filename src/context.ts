import { type Database, database } from "./clients/database/client.ts";
import {
  type DataOfLoathingClient,
  dataOfLoathingClient,
} from "./clients/dataOfLoathing.ts";
import { type DiscordClient, discordClient } from "./clients/discord.ts";
import { type GreenboxClient, greenboxClient } from "./clients/greenbox.ts";
import { type KolClient, kolClient } from "./clients/kol.ts";
import { type WikiClient, wikiClient } from "./clients/wiki.ts";
import { type Config, config } from "./config.ts";
import { scheduler } from "./scheduler.ts";
import type { Scheduler } from "./utils/scheduler.ts";

/** Everything commands, features and routes need from outside themselves */
export type Context = {
  config: Config;
  db: Database;
  discord: DiscordClient;
  kol: KolClient;
  dol: DataOfLoathingClient;
  wiki: WikiClient;
  greenbox: GreenboxClient;
  scheduler: Scheduler;
};

export function createContext(): Context {
  return {
    config,
    db: database,
    discord: discordClient,
    kol: kolClient,
    dol: dataOfLoathingClient,
    wiki: wikiClient,
    greenbox: greenboxClient,
    scheduler,
  };
}
