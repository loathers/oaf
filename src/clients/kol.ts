import { Client, RolloverError } from "kol.js";
import { Clan } from "kol.js/domains/Clan";
import { DisplayCase } from "kol.js/domains/DisplayCase";

import { config } from "../config.ts";
import { cached } from "../utils/cached.ts";

export class KolClient extends Client {
  readonly clan = new Clan(this);
  readonly displayCase = new DisplayCase(this);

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
