import {
  AttachmentBuilder,
  bold,
  type ChatInputCommandInteraction,
  heading,
  hyperlink,
  italic,
  MessageFlags,
  messageLink,
  SlashCommandBuilder,
  unorderedList,
} from "discord.js";
import { LoathingDate, toWikiLink } from "kol.js";
import { MrStoreUrgency } from "kol.js/domains/MrStore";
import type { Context } from "../../context.ts";
import { buildGlobals } from "../../features/dailyGlobals.ts";
import { checkStore } from "../../features/mrStore.ts";
import {
  getTowerStatus,
  TIME_TWITCHING_TOOLBELT,
  TIME_TWITCHING_TOWER,
} from "../../features/timeTwitchingTower.ts";
import { formatPlayer } from "../../utils/discord.ts";
import { getRandom, lf, pluralize } from "../../utils/general.ts";
import { renderSvg } from "../../utils/svg.ts";
import { postRaffleOnRollover } from "../kol/raffle.ts";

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

async function buildTitleMessage(
  ctx: Context,
  adjective: string,
): Promise<Message> {
  const date = new LoathingDate();

  const holidays = date.getHolidays();
  const dateStr = `Today is ${bold(date.toString())}${holidays.length > 0 ? `  (${lf.format(holidays.map((h) => hyperlink(h, toWikiLink(h))))})` : ""}`;

  const lines = [
    `# The Daily Toot \u{1F4EF}`,
    italic(`from your ${adjective} ASS`),
    "",
    dateStr,
    date.getMoonDescription(),
  ];

  try {
    const towerLine = await timeTwitchingTowerLine(ctx);
    if (towerLine) lines.push(towerLine);
  } catch {
    // The tower line is non-critical
  }

  const files: AttachmentBuilder[] = [];
  try {
    const png = await renderSvg(date.getMoonsAsSvg());
    if (png) files.push(new AttachmentBuilder(png, { name: "moons.png" }));
  } catch {
    // Moon rendering is non-critical
  }

  return { content: lines.join("\n"), files };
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

type Message = { content: string; files?: AttachmentBuilder[] };

async function buildSection(
  ctx: Context,
  name: string,
  fn: () => Promise<Message | null>,
): Promise<Message | null> {
  try {
    return await fn();
  } catch (error) {
    await ctx.discord.alert(
      `${name} section failed in newsletter: ${String(error)}`,
    );
    return null;
  }
}

async function onRollover(ctx: Context) {
  const guild = await ctx.discord.guilds.fetch(ctx.config.GUILD_ID);
  const channel = guild?.channels.cache.get(ctx.config.NEWSLETTER_CHANNEL_ID);

  if (!channel?.isTextBased()) {
    await ctx.discord.alert("Newsletter channel not found or not text-based");
    return;
  }

  const adjective = new LoathingDate().isAprilFools()
    ? "foolish"
    : getRandom(ADJECTIVES);
  const titleMessage = await buildTitleMessage(ctx, adjective);
  await channel.send({ ...titleMessage, allowedMentions: { users: [] } });

  const messages = [
    await buildSection(ctx, "Birthdays", async () => {
      const content = await birthdaySection(ctx);
      return content ? { content } : null;
    }),
    await buildSection(ctx, "Mr. Store", async () => {
      const content = await mrStoreSection(ctx);
      return content ? { content } : null;
    }),
    await buildSection(ctx, "Raffle", async () => {
      const raffleMessage = await postRaffleOnRollover(ctx);
      if (!raffleMessage) return null;
      return {
        content: `${heading("Raffle Results \u{1F3B0}", 2)}\n\n${messageLink(raffleMessage.channelId, raffleMessage.id, ctx.config.GUILD_ID)}`,
      };
    }),
  ];

  for (const message of messages) {
    if (!message) continue;
    const sentMessage = await channel.send({
      ...message,
      allowedMentions: { users: [] },
    });
    await sentMessage.crosspost();
  }

  // Build and send the Globals message (editable in-place as consensus forms)
  const gameday = LoathingDate.gameDayFromRealDate(new Date());
  const globalsContent = await buildGlobals(ctx, gameday);
  const globalsMsg = await channel.send({
    content: globalsContent,
    allowedMentions: { users: [] },
  });
  await ctx.db.settings.setGlobalsMessage(
    globalsMsg.id,
    globalsMsg.channelId,
    gameday,
  );
  await globalsMsg.crosspost();
}

export const data = new SlashCommandBuilder()
  .setName("daily")
  .setDescription("Manually trigger the Daily Toot newsletter");

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  if (!interaction.inCachedGuild()) return;

  if (!interaction.member.roles.cache.has(ctx.config.EXTENDED_TEAM_ROLE_ID)) {
    await interaction.reply({
      content: "You are not permitted to trigger the newsletter.",
      flags: [MessageFlags.Ephemeral],
    });
    return;
  }

  ctx.kol.assertNotRollover();

  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
  await onRollover(ctx);
  await interaction.editReply("Newsletter posted!");
}

export function init(ctx: Context) {
  ctx.kol.on("rollover", () => {
    void ctx.discord.alert("Rollover is complete");
  });

  ctx.kol.on("rollover", () => {
    void (async () => {
      try {
        await checkStore(ctx);
        await onRollover(ctx);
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
