import { Client, RolloverError } from "kol.js";
import { AutomatedFuture } from "kol.js/domains/AutomatedFuture";
import { Bookmobile } from "kol.js/domains/Bookmobile";
import { Clan } from "kol.js/domains/Clan";
import { DisplayCase } from "kol.js/domains/DisplayCase";
import { DreadsylvaniaDungeon } from "kol.js/domains/Dreadsylvania";
import { FloralMercantileExchange } from "kol.js/domains/FloralMercantileExchange";
import { Leaderboard } from "kol.js/domains/Leaderboard";
import { MrStore } from "kol.js/domains/MrStore";
import { Pvp } from "kol.js/domains/Pvp";
import { Raffle } from "kol.js/domains/Raffle";
import { RenaissanceTimes } from "kol.js/domains/RenaissanceTimes";
import { SkeletonOfCrimboPast } from "kol.js/domains/SkeletonOfCrimboPast";

import { config } from "../config.ts";
import { cached } from "../utils/cached.ts";

export class KolClient extends Client {
  readonly automatedFuture = new AutomatedFuture(this);
  readonly bookmobile = new Bookmobile(this);
  readonly clan = new Clan(this);
  readonly displayCase = new DisplayCase(this);
  readonly dreadsylvania = new DreadsylvaniaDungeon(this);
  readonly floralExchange = new FloralMercantileExchange(this);
  readonly leaderboard = new Leaderboard(this);
  readonly mrStore = new MrStore(this);
  readonly pvp = new Pvp(this);
  readonly raffle = new Raffle(this);
  readonly renaissanceTimes = new RenaissanceTimes(this);
  readonly skeletonOfCrimboPast = new SkeletonOfCrimboPast(this);

  #mallPrice = cached((itemId: number) => super.getMallPrice(itemId), {
    ttl: 60 * 60 * 1000,
  });

  override getMallPrice(item: Parameters<Client["getMallPrice"]>[0]) {
    return this.#mallPrice(typeof item === "number" ? item : item.id);
  }

  assertNotRollover(): void {
    if (this.isRollover()) throw new RolloverError();
  }
}

export const kolClient = new KolClient(config.KOL_USER, config.KOL_PASS);
