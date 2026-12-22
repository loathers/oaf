import * as announcements from "./announcements.js";
import * as aprilFools from "./aprilFools.js";
import * as banMe from "./banMe.js";
import * as crowdsource from "./crowdsource.js";
import * as itom from "./itom.js";
import * as joust from "./joust.js";
import * as kmail from "./kmail.js";
import * as listenerRole from "./listenerRole.js";
import * as parkaPrank from "./parkaPrank.js";
import * as pvp from "./pvp.js";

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
