import * as announcements from "./announcements.ts";
import * as aprilFools from "./aprilFools.ts";
import * as banMe from "./banMe.ts";
import * as crowdsource from "./crowdsource.ts";
import * as itom from "./itom.ts";
import * as joust from "./joust.ts";
import * as kmail from "./kmail.ts";
import * as listenerRole from "./listenerRole.ts";
import * as parkaPrank from "./parkaPrank.ts";
import * as pvp from "./pvp.ts";

const FEATURES = {
  announcements,
  aprilFools,
  banMe,
  crowdsource,
  itom,
  joust,
  kmail,
  listenerRole,
  parkaPrank,
  pvp,
} satisfies Record<string, { init: () => void }>;

export function initFeatures() {
  for (const [name, feature] of Object.entries(FEATURES)) {
    try {
      feature.init();
    } catch (error) {
      console.error(`Init failed for ${name}:`, error);
    }
  }
}
