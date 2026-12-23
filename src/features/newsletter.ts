import {
  AttachmentBuilder,
  ButtonStyle,
  bold,
  ContainerBuilder,
  heading,
  hyperlink,
  italic,
  MessageFlags,
  messageLink,
  unorderedList,
} from "discord.js";
import { LoathingDate, toWikiLink } from "kol.js";
import { MrStoreUrgency } from "kol.js/domains/MrStore";
import type { Context } from "../context.ts";
import {
  getTowerStatus,
  TIME_TWITCHING_TOOLBELT,
  TIME_TWITCHING_TOWER,
} from "../kol/timeTwitchingTower.ts";
import { buildGlobals, GLOBALS_COMPONENT_ID } from "../lib/dailyGlobals.ts";
import { checkStore } from "../lib/mrStore.ts";
import { postRaffleOnRollover } from "../lib/raffle.ts";
import { formatPlayer } from "../utils/discord.ts";
import { getRandom, lf, pluralize } from "../utils/general.ts";
import { renderSvg } from "../utils/svg.ts";

const ADJECTIVES = [
  // Butt jokes
  "callipygian",
  "cheeky",
  "cracking",
  "divided",
  "edible",
  "fragrant",
  "hungry",
  "japing",
  "muscular",
  "poppin'",
  "relaxed",
  "retentive",
  'sweaty (in the "tryhard" sense)',
  "thick-as-thieves",
  "tight-knit",
  "well-rounded",
  "wholesome",
  // Generic words
  "charismatic",
  "dazzling",
  "dependable",
  "devoted",
  "enthusiastic",
  "fabulous",
  "friendly",
  "glamorous",
  "homely",
  "humble",
  "jocular",
  "jovial",
  "lugubrious",
  "loving",
  "loyal",
  "magnificent",
  "marxist",
  "ponderous",
  "radiant",
  "radical",
  "spectacular",
  "steadfast",
  "toothsome",
];

// Relies on checkStore having just synced the MrStoreItem table
async function timeTwitchingTowerLine(ctx: Context): Promise<string | null> {
  const toolbelt = await ctx.db.mrStore.getMrStoreItemByName(
    TIME_TWITCHING_TOOLBELT,
  );
  const status = getTowerStatus(toolbelt, LoathingDate.getRollover());
  if (!status) return null;

  const towerLink = hyperlink(
    TIME_TWITCHING_TOWER,
    toWikiLink(TIME_TWITCHING_TOWER),
  );
  switch (status) {
    case "opened":
      return `The ${towerLink} has opened \u{23F3}`;
    case "open":
      return `The ${towerLink} is open \u{23F3}`;
    case "closed":
      return `The ${towerLink} has closed \u{231B}`;
  }
}

type Title = {
  text: string;
  moons: AttachmentBuilder | null;
  tower: string | null;
};

async function buildTitle(ctx: Context, adjective: string): Promise<Title> {
  const date = new LoathingDate();

  const holidays = date.getHolidays();
  const dateStr = `Today is ${bold(date.toString())}${holidays.length > 0 ? `  (${lf.format(holidays.map((h) => hyperlink(h, toWikiLink(h))))})` : ""}`;

  const text = [
    `# The Daily Toot \u{1F4EF}`,
    italic(`from your ${adjective} ASS`),
    "",
    dateStr,
    date.getMoonDescription(),
  ].join("\n");

  let tower: string | null = null;
  try {
    tower = await timeTwitchingTowerLine(ctx);
  } catch {
    // The tower line is non-critical
  }

  let moons: AttachmentBuilder | null = null;
  try {
    const png = await renderSvg(date.getMoonsAsSvg());
    if (png) moons = new AttachmentBuilder(png, { name: "moons.png" });
  } catch {
    // Moon rendering is non-critical
  }

  return { text, moons, tower };
}

async function birthdaySection(ctx: Context): Promise<string | null> {
  const birthdays = await ctx.db.players.getBirthdays();

  if (birthdays.length === 0) return null;

  const currentYear = new Date().getFullYear();

  const byAge = Map.groupBy(
    birthdays,
    (p) => currentYear - p.accountCreationDate.getFullYear(),
  );

  const content = [...byAge]
    .toSorted(([a], [b]) => a - b)
    .map(([age, players]) => {
      const playerTags = players.map((p) => formatPlayer(p));
      return `${pluralize(age, "year")} old: ${lf.format(playerTags)}${age === 11 ? " (ridiculous; not even funny)" : ""}`;
    })
    .join("\n");

  return `${heading("In-Game Birthdays \u{1F382}", 2)}\n\n${content}`;
}

async function mrStoreSection(ctx: Context): Promise<string | null> {
  const items = await ctx.kol.mrStore.getCurrentItems();
  const urgent = items.filter((i) => i.urgency > MrStoreUrgency.None);
  if (urgent.length === 0) return null;

  const lines = urgent.map((i) => {
    const urgency = i.urgency === MrStoreUrgency.Today ? bold("today") : "soon";
    return `${bold(i.name)} is leaving ${urgency}`;
  });

  return `${heading("Mr. Store \u{1F642}", 2)}\n\n${unorderedList(lines)}`;
}

async function buildSection<T>(
  ctx: Context,
  name: string,
  fn: () => Promise<T | null>,
): Promise<T | null> {
  try {
    return await fn();
  } catch (error) {
    await ctx.discord.alert(
      `${name} section failed in newsletter: ${String(error)}`,
    );
    return null;
  }
}

type RaffleMessage = { channelId: string; id: string };

export async function buildNewsletter(
  ctx: Context,
  raffle: RaffleMessage | null,
) {
  const adjective = new LoathingDate().isAprilFools()
    ? "foolish"
    : getRandom(ADJECTIVES);
  const title = await buildTitle(ctx, adjective);

  const birthdays = await buildSection(ctx, "Birthdays", () =>
    birthdaySection(ctx),
  );
  const mrStore = await buildSection(ctx, "Mr. Store", () =>
    mrStoreSection(ctx),
  );

  const gameday = LoathingDate.gameDayFromRealDate(new Date());
  const globals = await buildGlobals(ctx, gameday);

  const container = new ContainerBuilder().addTextDisplayComponents((t) =>
    t.setContent(title.text),
  );
  if (title.moons) {
    container.addMediaGalleryComponents((g) =>
      g.addItems((i) =>
        i.setURL("attachment://moons.png").setDescription("Today's moons"),
      ),
    );
  }
  if (title.tower) {
    const tower = title.tower;
    container.addTextDisplayComponents((t) => t.setContent(tower));
  }

  for (const section of [birthdays, mrStore]) {
    if (!section) continue;
    container
      .addSeparatorComponents((s) => s)
      .addTextDisplayComponents((t) => t.setContent(section));
  }

  if (raffle) {
    container
      .addSeparatorComponents((s) => s)
      .addSectionComponents((s) =>
        s
          .addTextDisplayComponents((t) =>
            t.setContent(heading("Raffle Results \u{1F3B0}", 2)),
          )
          .setButtonAccessory((b) =>
            b
              .setStyle(ButtonStyle.Link)
              .setLabel("See the winners")
              .setURL(
                messageLink(raffle.channelId, raffle.id, ctx.config.GUILD_ID),
              ),
          ),
      );
  }

  container
    .addSeparatorComponents((s) => s)
    .addTextDisplayComponents((t) =>
      t.setId(GLOBALS_COMPONENT_ID).setContent(globals),
    );

  return {
    gameday,
    message: {
      components: [container],
      files: title.moons ? [title.moons] : [],
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { users: [] },
    } as const,
  };
}

export async function postNewsletter(ctx: Context) {
  const guild = await ctx.discord.guilds.fetch(ctx.config.GUILD_ID);
  const channel = guild?.channels.cache.get(ctx.config.NEWSLETTER_CHANNEL_ID);

  if (!channel?.isTextBased()) {
    await ctx.discord.alert("Newsletter channel not found or not text-based");
    return;
  }

  const raffle = await buildSection(ctx, "Raffle", () =>
    postRaffleOnRollover(ctx),
  );
  const newsletter = await buildNewsletter(ctx, raffle);
  const message = await channel.send(newsletter.message);

  // Globals are edited into this message as reports come in
  await ctx.db.settings.setGlobalsMessage(
    message.id,
    message.channelId,
    newsletter.gameday,
  );
  await message.crosspost();
}

export function init(ctx: Context) {
  ctx.kol.on("rollover", () => {
    void ctx.discord.alert("Rollover is complete");
  });

  ctx.kol.on("rollover", () => {
    void (async () => {
      try {
        await checkStore(ctx);
        await postNewsletter(ctx);
      } catch (error) {
        await ctx.discord.alert(
          "Failed to post newsletter after rollover",
          undefined,
          error,
        );
      }
    })();
  });
}
