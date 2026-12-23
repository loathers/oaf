import type { Context } from "../context.ts";
import * as announcements from "./announcements.ts";
import * as aprilFools from "./aprilFools.ts";
import * as banMe from "./banMe.ts";
import * as crowdsource from "./crowdsource.ts";
import * as dungeonStatus from "./dungeonStatus.ts";
import * as flowerAlerts from "./flowerAlerts.ts";
import * as gameDataReload from "./gameDataReload.ts";
import * as itom from "./itom.ts";
import * as joust from "./joust.ts";
import * as kmail from "./kmail.ts";
import * as listenerRole from "./listenerRole.ts";
import * as newsletter from "./newsletter.ts";
import * as parkaPrank from "./parkaPrank.ts";
import * as pvp from "./pvp.ts";
import * as reminders from "./reminders.ts";
import * as starboard from "./starboard.ts";
import * as verification from "./verification.ts";
import * as wikiLinks from "./wikiLinks.ts";

type Feature = { init: (ctx: Context) => unknown };

const FEATURES: Record<string, Feature> = {
  announcements,
  aprilFools,
  banMe,
  crowdsource,
  dungeonStatus,
  flowerAlerts,
  gameDataReload,
  itom,
  joust,
  kmail,
  listenerRole,
  newsletter,
  parkaPrank,
  pvp,
  reminders,
  starboard,
  verification,
  wikiLinks,
};

export async function initFeatures(ctx: Context) {
  for (const [name, feature] of Object.entries(FEATURES)) {
    try {
      await feature.init(ctx);
    } catch (error) {
      console.error(`Init failed for ${name}:`, error);
    }
  }
}
