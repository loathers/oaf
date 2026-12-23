import * as brainiac from "./clan/brainiac.ts";
import * as brains from "./clan/brains.ts";
import * as clan from "./clan/clan.ts";
import * as done from "./clan/done.ts";
import * as skills from "./clan/skills.ts";
import * as status from "./clan/status.ts";
import * as unwhitelist from "./clan/unwhitelist.ts";
import * as whitelist from "./clan/whitelist.ts";
import type { CommandHandler } from "./dispatch.ts";
import * as automatedfuture from "./kol/automatedfuture.ts";
import * as bookmobile from "./kol/bookmobile.ts";
import * as claim from "./kol/claim.ts";
import * as date from "./kol/date.ts";
import * as exchange from "./kol/exchange.ts";
import * as fairy from "./kol/fairy.ts";
import * as flowers from "./kol/flowers.ts";
import * as itemdrop from "./kol/itemdrop.ts";
import * as jicksword from "./kol/jicksword.ts";
import * as leaderboard from "./kol/leaderboard.ts";
import * as leprechaun from "./kol/leprechaun.ts";
import * as level from "./kol/level.ts";
import * as museum from "./kol/museum.ts";
import * as offers from "./kol/offers.ts";
import * as raffle from "./kol/raffle.ts";
import * as reversefairy from "./kol/reversefairy.ts";
import * as reverseleprechaun from "./kol/reverseleprechaun.ts";
import * as sombrero from "./kol/sombrero.ts";
import * as stat from "./kol/stat.ts";
import * as substat from "./kol/substat.ts";
import * as volleyball from "./kol/volleyball.ts";
import * as whois from "./kol/whois.ts";
import * as admin from "./misc/admin.ts";
import * as daily from "./misc/daily.ts";
import * as kenny from "./misc/kenny.ts";
import * as libram from "./misc/libram.ts";
import * as map from "./misc/map.ts";
import * as messiah from "./misc/messiah.ts";
import * as mug from "./misc/mug.ts";
import * as oops from "./misc/oops.ts";
import * as orb from "./misc/orb.ts";
import * as prswelcome from "./misc/prswelcome.ts";
import * as purge from "./misc/purge.ts";
import * as remind from "./misc/remind.ts";
import * as rename from "./misc/rename.ts";
import * as role from "./misc/role.ts";
import * as roll from "./misc/roll.ts";
import * as tag from "./misc/tag.ts";
import * as tagger from "./misc/tagger.ts";
import * as version from "./misc/version.ts";
import * as vonnegut from "./misc/vonnegut.ts";
import * as effect from "./wiki/effect.ts";
import * as familiar from "./wiki/familiar.ts";
import * as item from "./wiki/item.ts";
import * as mafia from "./wiki/mafia.ts";
import * as monster from "./wiki/monster.ts";
import * as pizza from "./wiki/pizza.ts";
import * as rescan from "./wiki/rescan.ts";
import * as skill from "./wiki/skill.ts";
import * as wiki from "./wiki/wiki.ts";

export const COMMANDS: CommandHandler[] = [
  brainiac,
  brains,
  clan,
  done,
  skills,
  status,
  unwhitelist,
  whitelist,
  automatedfuture,
  bookmobile,
  claim,
  date,
  exchange,
  fairy,
  flowers,
  itemdrop,
  jicksword,
  leaderboard,
  leprechaun,
  level,
  museum,
  offers,
  raffle,
  reversefairy,
  reverseleprechaun,
  sombrero,
  stat,
  substat,
  volleyball,
  whois,
  admin,
  daily,
  kenny,
  libram,
  map,
  messiah,
  mug,
  oops,
  orb,
  prswelcome,
  purge,
  remind,
  rename,
  role,
  roll,
  tag,
  tagger,
  version,
  vonnegut,
  effect,
  familiar,
  item,
  mafia,
  monster,
  pizza,
  rescan,
  skill,
  wiki,
];
