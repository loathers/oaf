import {
  type APIMessageTopLevelComponent,
  bold,
  ComponentType,
  heading,
  hideLinkEmbed,
  hyperlink,
  italic,
} from "discord.js";
import { LoathingDate } from "kol.js";
import * as z from "zod";
import type { Context } from "../context.ts";

// ── Daily key definitions ──

const numberFormat = new Intl.NumberFormat();

const socpSchema = z.object({ itemId: z.number().int(), price: z.number() });

/** The Skeleton of Crimbo Past daily is stored as JSON in the value column */
export function parseSocp(data: string) {
  return socpSchema.parse(JSON.parse(data));
}

async function renderSocp(ctx: Context, data: string): Promise<string> {
  const { itemId, price } = parseSocp(data);

  const item = ctx.dol.findItemById(itemId);
  if (!item) return data;

  const wikiLink = ctx.dol.getWikiLink(item);
  const itemDisplay = wikiLink
    ? hyperlink(item.name, hideLinkEmbed(wikiLink))
    : item.name;

  const value = await (async () => {
    if (price <= 0) return null;
    if (!item.tradeable) return `\u{267E}\u{FE0F}`;
    try {
      const mallPrice = (await ctx.kol.getMallPrice(item.id)).mallPrice;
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

function renderRestaurantItem(ctx: Context, data: string): string {
  const item = ctx.dol.findItemByName(data);
  if (!item) return data;
  const link = hyperlink(data, hideLinkEmbed(ctx.dol.getWikiLink(item) ?? ""));
  const price = item.autosell * 3;
  return `${link} (${price > 0 ? `${price} Meat` : "unknown price"})`;
}

export type DailyGlobal = {
  key: string;
  displayName: string;
  crowdsourced: boolean;
  render?: (ctx: Context, data: string) => Promise<string> | string;
};

export const DAILY_GLOBALS: DailyGlobal[] = [
  {
    key: "snootee",
    displayName: "Chez Snootée",
    crowdsourced: true,
    render: renderRestaurantItem,
  },
  {
    key: "microbrewery",
    displayName: "Gnomish Microbrewery",
    crowdsourced: true,
    render: renderRestaurantItem,
  },
  {
    key: "jickjar",
    displayName: "Jick Jar",
    crowdsourced: true,
    render: (_ctx, data) =>
      `players whose id % 23 = ${data} can make a ${hyperlink("jar of psychoses (Jick)", hideLinkEmbed("https://wiki.kingdomofloathing.com/Jar%5Fof%5Fpsychoses%5F(Jick)"))} today!`,
  },
  {
    key: "votemonster",
    displayName: "Voting Booth Monster",
    crowdsourced: true,
    render: (ctx, data) => {
      const monster = ctx.dol.findMonsterByName(data);
      if (!monster) return data;
      const wikiLink = ctx.dol.getWikiLink(monster);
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
    render: (_ctx, data) => `+${data}% all stats`,
  },
];

export const CONSENSUS_THRESHOLD = 5;

// ── SOCP fetching ──

async function fetchSocpData(ctx: Context): Promise<string> {
  const special = await ctx.kol.skeletonOfCrimboPast.getDailySpecial();
  if (!special) throw new Error("Could not fetch SOCP data");

  const { descId, price } = special;

  const item = ctx.dol.findItemByDescId(descId);
  if (!item) throw new Error(`Unknown item with descid ${descId}`);

  return JSON.stringify({
    itemId: item.id,
    price,
  } satisfies z.input<typeof socpSchema>);
}

// ── Globals message ──

async function renderDailyValue(
  ctx: Context,
  entry: DailyGlobal,
  data: string,
): Promise<string> {
  if (!entry.render) return data;
  try {
    return await entry.render(ctx, data);
  } catch {
    return data;
  }
}

export async function buildGlobalsContent(
  ctx: Context,
  gameday: number,
): Promise<string> {
  const dailies = await ctx.db.dailies.getDailiesForGameday(gameday);
  const dailyByKey = new Map(dailies.map((d) => [d.key, d]));

  const lines = [`${heading("Globals \u{1F30D}", 2)}`];

  for (const entry of DAILY_GLOBALS) {
    const daily = dailyByKey.get(entry.key);
    let display: string;
    if (daily) {
      const rendered = await renderDailyValue(ctx, entry, daily.value);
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

/** Marks the globals text in the newsletter, so it can be edited in place as reports arrive. */
export const GLOBALS_COMPONENT_ID = 1000;

function withGlobals(
  components: APIMessageTopLevelComponent[],
  content: string,
): APIMessageTopLevelComponent[] {
  return components.map((component) => {
    if (component.type !== ComponentType.Container) return component;
    return {
      ...component,
      components: component.components.map((inner) =>
        inner.type === ComponentType.TextDisplay &&
        inner.id === GLOBALS_COMPONENT_ID
          ? { ...inner, content }
          : inner,
      ),
    };
  });
}

export async function updateGlobalsMessage(ctx: Context) {
  try {
    const gameday = LoathingDate.gameDayFromRealDate(new Date());
    const stored = await ctx.db.settings.getGlobalsMessage(gameday);
    if (!stored) return;

    const guild = await ctx.discord.guilds.fetch(ctx.config.GUILD_ID);
    const channel = guild?.channels.cache.get(stored.channelId);
    if (!channel?.isTextBased()) return;

    const message = await channel.messages.fetch(stored.messageId);
    const content = await buildGlobalsContent(ctx, gameday);
    await message.edit({
      components: withGlobals(
        message.components.map((c) => c.toJSON()),
        content,
      ),
      allowedMentions: { users: [] },
    });
  } catch {
    // Message may have been deleted - silently ignore
  }
}

export async function buildGlobals(
  ctx: Context,
  gameday: number,
): Promise<string> {
  try {
    const socpData = await fetchSocpData(ctx);
    await ctx.db.dailies.upsertDaily("socp", gameday, socpData, true);
  } catch {
    // SOCP fetch failed - placeholder will show
  }

  return await buildGlobalsContent(ctx, gameday);
}
