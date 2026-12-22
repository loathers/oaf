import type { CommandHandler } from "../clients/discord.js";
import * as brainiac from "./clan/brainiac.js";
import * as brains from "./clan/brains.js";
import * as clan from "./clan/clan.js";
import * as done from "./clan/done.js";
import * as skills from "./clan/skills.js";
import * as status from "./clan/status.js";
import * as unwhitelist from "./clan/unwhitelist.js";
import * as whitelist from "./clan/whitelist.js";
import * as automatedfuture from "./kol/automatedfuture.js";
import * as bookmobile from "./kol/bookmobile.js";
import * as claim from "./kol/claim.js";
import * as date from "./kol/date.js";
import * as exchange from "./kol/exchange.js";
import * as fairy from "./kol/fairy.js";
import * as flowers from "./kol/flowers.js";
import * as itemdrop from "./kol/itemdrop.js";
import * as jicksword from "./kol/jicksword.js";
import * as leaderboard from "./kol/leaderboard.js";
import * as leprechaun from "./kol/leprechaun.js";
import * as level from "./kol/level.js";
import * as museum from "./kol/museum.js";
import * as offers from "./kol/offers.js";
import * as raffle from "./kol/raffle.js";
import * as reversefairy from "./kol/reversefairy.js";
import * as reverseleprechaun from "./kol/reverseleprechaun.js";
import * as sombrero from "./kol/sombrero.js";
import * as stat from "./kol/stat.js";
import * as substat from "./kol/substat.js";
import * as volleyball from "./kol/volleyball.js";
import * as whois from "./kol/whois.js";
import * as admin from "./misc/admin.js";
import * as daily from "./misc/daily.js";
import * as kenny from "./misc/kenny.js";
import * as libram from "./misc/libram.js";
import * as map from "./misc/map.js";
import * as messiah from "./misc/messiah.js";
import * as mug from "./misc/mug.js";
import * as oops from "./misc/oops.js";
import * as orb from "./misc/orb.js";
import * as prswelcome from "./misc/prswelcome.js";
import * as purge from "./misc/purge.js";
import * as remind from "./misc/remind.js";
import * as rename from "./misc/rename.js";
import * as role from "./misc/role.js";
import * as roll from "./misc/roll.js";
import * as tag from "./misc/tag.js";
import * as tagger from "./misc/tagger.js";
import * as version from "./misc/version.js";
import * as vonnegut from "./misc/vonnegut.js";
import * as effect from "./wiki/effect.js";
import * as familiar from "./wiki/familiar.js";
import * as item from "./wiki/item.js";
import * as mafia from "./wiki/mafia.js";
import * as monster from "./wiki/monster.js";
import * as pizza from "./wiki/pizza.js";
import * as rescan from "./wiki/rescan.js";
import * as skill from "./wiki/skill.js";
import * as wiki from "./wiki/wiki.js";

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
