import type { Context } from "../context.ts";
import * as announcements from "./announcements.ts";
import * as aprilFools from "./aprilFools.ts";
import * as banMe from "./banMe.ts";
import * as crowdsource from "./crowdsource.ts";
import * as flowerAlerts from "./flowerAlerts.ts";
import * as itom from "./itom.ts";
import * as joust from "./joust.ts";
import * as kmail from "./kmail.ts";
import * as listenerRole from "./listenerRole.ts";
import * as parkaPrank from "./parkaPrank.ts";
import * as pvp from "./pvp.ts";

type Feature = { init: (ctx: Context) => void };

const FEATURES: Record<string, Feature> = {
  announcements,
  aprilFools,
  banMe,
  crowdsource,
  flowerAlerts,
  itom,
  joust,
  kmail,
  listenerRole,
  parkaPrank,
  pvp,
};

export function initFeatures(ctx: Context) {
  for (const [name, feature] of Object.entries(FEATURES)) {
    try {
      feature.init(ctx);
    } catch (error) {
      console.error(`Init failed for ${name}:`, error);
    }
  }
}
