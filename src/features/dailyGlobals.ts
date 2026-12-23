import { bold, heading, hideLinkEmbed, hyperlink, italic } from "discord.js";
import { LoathingDate } from "kol.js";
import { SkeletonOfCrimboPast } from "kol.js/domains/SkeletonOfCrimboPast";
import * as z from "zod";
import {
  getDailiesForGameday,
  upsertDaily,
} from "../clients/database/dailies.ts";
import { getGlobalsMessage } from "../clients/database/settings.ts";
import { dataOfLoathingClient } from "../clients/dataOfLoathing.ts";
import { discordClient } from "../clients/discord.ts";
import { getMallPrice, kolClient } from "../clients/kol.ts";
import { config } from "../config.ts";

// ── Daily key definitions ──

const numberFormat = new Intl.NumberFormat();

const socpSchema = z.object({ itemId: z.number().int(), price: z.number() });

/** The Skeleton of Crimbo Past daily is stored as JSON in the value column */
export function parseSocp(data: string) {
  return socpSchema.parse(JSON.parse(data));
}

async function renderSocp(data: string): Promise<string> {
  const { itemId, price } = parseSocp(data);

  const item = dataOfLoathingClient.findItemById(itemId);
  if (!item) return data;

  const wikiLink = dataOfLoathingClient.getWikiLink(item);
  const itemDisplay = wikiLink
    ? hyperlink(item.name, hideLinkEmbed(wikiLink))
    : item.name;

  const value = await (async () => {
    if (price <= 0) return null;
    if (!item.tradeable) return `\u{267E}\u{FE0F}`;
    try {
      const mallPrice = (await getMallPrice(item.id)).mallPrice;
      const meatPerKnuckle = numberFormat.format(Math.round(mallPrice / price));
      return hyperlink(
        `${meatPerKnuckle} Meat`,
        hideLinkEmbed(`https://pricegun.loathers.net/item/${item.id}`),
      );
    } catch {
      return null;
    }
  })();

  return `${itemDisplay} for ${numberFormat.format(price)} knucklebones${value ? ` (${value}/\u{1F9B4})` : ""}`;
}

function renderRestaurantItem(data: string): string {
  const item = dataOfLoathingClient.findItemByName(data);
  if (!item) return data;
  const link = hyperlink(
    data,
    hideLinkEmbed(dataOfLoathingClient.getWikiLink(item) ?? ""),
  );
  const price = item.autosell * 3;
  return `${link} (${price > 0 ? `${price} Meat` : "unknown price"})`;
}

export type DailyGlobal = {
  key: string;
  displayName: string;
  crowdsourced: boolean;
  render?: (data: string) => Promise<string> | string;
};

export const DAILY_GLOBALS: DailyGlobal[] = [
  {
    key: "snootee",
    displayName: "Chez Snootée",
    crowdsourced: true,
    render: (data) => renderRestaurantItem(data),
  },
  {
    key: "microbrewery",
    displayName: "Gnomish Microbrewery",
    crowdsourced: true,
    render: (data) => renderRestaurantItem(data),
  },
  {
    key: "jickjar",
    displayName: "Jick Jar",
    crowdsourced: true,
    render: (data) =>
      `players whose id % 23 = ${data} can make a ${hyperlink("jar of psychoses (Jick)", hideLinkEmbed("https://wiki.kingdomofloathing.com/Jar%5Fof%5Fpsychoses%5F(Jick)"))} today!`,
  },
  {
    key: "votemonster",
    displayName: "Voting Booth Monster",
    crowdsourced: true,
    render: (data) => {
      const monster = dataOfLoathingClient.findMonsterByName(data);
      if (!monster) return data;
      const wikiLink = dataOfLoathingClient.getWikiLink(monster);
      return wikiLink ? hyperlink(data, hideLinkEmbed(wikiLink)) : data;
    },
  },
  {
    key: "socp",
    displayName: "Skeleton of Crimbo Past",
    crowdsourced: false,
    render: renderSocp,
  },
  {
    key: "g9",
    displayName: "Experimental Effect G-9",
    crowdsourced: true,
    render: (data) => `+${data}% all stats`,
  },
];

export const CONSENSUS_THRESHOLD = 5;

// ── SOCP fetching ──

const socp = new SkeletonOfCrimboPast(kolClient);

async function fetchSocpData(): Promise<string> {
  const special = await socp.getDailySpecial();
  if (!special) throw new Error("Could not fetch SOCP data");

  const { descId, price } = special;

  const item = dataOfLoathingClient.findItemByDescId(descId);
  if (!item) throw new Error(`Unknown item with descid ${descId}`);

  return JSON.stringify({
    itemId: item.id,
    price,
  } satisfies z.input<typeof socpSchema>);
}

// ── Globals message ──

async function renderDailyValue(
  entry: DailyGlobal,
  data: string,
): Promise<string> {
  if (!entry.render) return data;
  try {
    return await entry.render(data);
  } catch {
    return data;
  }
}

export async function buildGlobalsContent(gameday: number): Promise<string> {
  const dailies = await getDailiesForGameday(gameday);
  const dailyByKey = new Map(dailies.map((d) => [d.key, d]));

  const lines = [`${heading("Globals \u{1F30D}", 2)}`];

  for (const entry of DAILY_GLOBALS) {
    const daily = dailyByKey.get(entry.key);
    let display: string;
    if (daily) {
      const rendered = await renderDailyValue(entry, daily.value);
      display = daily.thresholdReached
        ? rendered
        : italic(`waiting for more reports, but I'm hearing ${rendered}`);
    } else {
      display = italic("waiting for reports");
    }
    lines.push(`${bold(entry.displayName)}: ${display}`);
  }

  return lines.join("\n");
}

export async function updateGlobalsMessage() {
  try {
    const gameday = LoathingDate.gameDayFromRealDate(new Date());
    const stored = await getGlobalsMessage(gameday);
    if (!stored) return;

    const guild = await discordClient.guilds.fetch(config.GUILD_ID);
    const channel = guild?.channels.cache.get(stored.channelId);
    if (!channel?.isTextBased()) return;

    const message = await channel.messages.fetch(stored.messageId);
    const content = await buildGlobalsContent(gameday);
    await message.edit({ content, allowedMentions: { users: [] } });
  } catch {
    // Message may have been deleted - silently ignore
  }
}

export async function buildGlobals(gameday: number): Promise<string> {
  try {
    const socpData = await fetchSocpData();
    await upsertDaily("socp", gameday, socpData, true);
  } catch {
    // SOCP fetch failed - placeholder will show
  }

  return await buildGlobalsContent(gameday);
}
