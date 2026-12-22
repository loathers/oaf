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
import { MrStore, MrStoreUrgency } from "kol.js/domains/MrStore";

import { getMrStoreItemByName } from "../../clients/database/mrStore.js";
import { getBirthdays } from "../../clients/database/players.js";
import { setGlobalsMessage } from "../../clients/database/settings.js";
import type { Player } from "../../clients/database/types.js";
import { discordClient } from "../../clients/discord.js";
import { assertNotRollover, kolClient } from "../../clients/kol.js";
import { config } from "../../config.js";
import { buildGlobals } from "../../features/dailyGlobals.js";
import { checkStore } from "../../features/mrStore.js";
import {
  getTowerStatus,
  TIME_TWITCHING_TOOLBELT,
  TIME_TWITCHING_TOWER,
} from "../../features/timeTwitchingTower.js";
import { formatPlayer } from "../../utils/discord.js";
import { englishJoin, getRandom } from "../../utils/general.js";
import { renderSvg } from "../../utils/svg.js";
import { postRaffleOnRollover } from "../kol/raffle.js";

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
async function timeTwitchingTowerLine(): Promise<string | null> {
  const toolbelt = await getMrStoreItemByName(TIME_TWITCHING_TOOLBELT);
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

async function buildTitleMessage(adjective: string): Promise<Message> {
  const date = new LoathingDate();

  const holidays = date.getHolidays();
  const dateStr = `Today is ${bold(date.toString())}${holidays.length > 0 ? `  (${englishJoin(holidays.map((h) => hyperlink(h, toWikiLink(h))))})` : ""}`;

  const lines = [
    `# The Daily Toot \u{1F4EF}`,
    italic(`from your ${adjective} ASS`),
    "",
    dateStr,
    date.getMoonDescription(),
  ];

  try {
    const towerLine = await timeTwitchingTowerLine();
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

async function birthdaySection(): Promise<string | null> {
  const result = await getBirthdays();
  const birthdays = result.rows;

  if (birthdays.length === 0) return null;

  const currentYear = new Date().getFullYear();

  const byAge = birthdays.reduce<Record<number, Player[]>>((acc, p) => {
    if (!p.accountCreationDate) return acc;
    const age = currentYear - p.accountCreationDate.getFullYear();
    acc[age] ??= [];
    acc[age].push(p);
    return acc;
  }, {});

  const content = Object.entries(byAge)
    .toSorted((a, b) => Number(a[0]) - Number(b[0]))
    .map(([age, players]) => {
      const playerTags = players.map((p) => formatPlayer(p));
      return `${age} year${age === "1" ? "" : "s"} old: ${englishJoin(
        playerTags,
      )}${age === "11" ? " (ridiculous; not even funny)" : ""}`;
    })
    .join("\n");

  return `${heading("In-Game Birthdays \u{1F382}", 2)}\n\n${content}`;
}

const mrStore = new MrStore(kolClient);

async function mrStoreSection(): Promise<string | null> {
  const items = await mrStore.getCurrentItems();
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
  name: string,
  fn: () => Promise<Message | null>,
): Promise<Message | null> {
  try {
    return await fn();
  } catch (error) {
    await discordClient.alert(
      `${name} section failed in newsletter: ${String(error)}`,
    );
    return null;
  }
}

async function onRollover() {
  const guild = await discordClient.guilds.fetch(config.GUILD_ID);
  const channel = guild?.channels.cache.get(config.NEWSLETTER_CHANNEL_ID);

  if (!channel?.isTextBased()) {
    await discordClient.alert("Newsletter channel not found or not text-based");
    return;
  }

  const adjective = new LoathingDate().isAprilFools()
    ? "foolish"
    : getRandom(ADJECTIVES);
  const titleMessage = await buildTitleMessage(adjective);
  await channel.send({ ...titleMessage, allowedMentions: { users: [] } });

  const messages = [
    await buildSection("Birthdays", async () => {
      const content = await birthdaySection();
      return content ? { content } : null;
    }),
    await buildSection("Mr. Store", async () => {
      const content = await mrStoreSection();
      return content ? { content } : null;
    }),
    await buildSection("Raffle", async () => {
      const raffleMessage = await postRaffleOnRollover();
      if (!raffleMessage) return null;
      return {
        content: `${heading("Raffle Results \u{1F3B0}", 2)}\n\n${messageLink(raffleMessage.channelId, raffleMessage.id)}`,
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
  const globalsContent = await buildGlobals(gameday);
  const globalsMsg = await channel.send({
    content: globalsContent,
    allowedMentions: { users: [] },
  });
  await setGlobalsMessage(globalsMsg.id, globalsMsg.channelId, gameday);
  await globalsMsg.crosspost();
}

export const data = new SlashCommandBuilder()
  .setName("daily")
  .setDescription("Manually trigger the Daily Toot newsletter");

export async function execute(interaction: ChatInputCommandInteraction) {
  if (!interaction.inCachedGuild()) return;

  if (!interaction.member.roles.cache.has(config.EXTENDED_TEAM_ROLE_ID)) {
    await interaction.reply({
      content: "You are not permitted to trigger the newsletter.",
      flags: [MessageFlags.Ephemeral],
    });
    return;
  }

  assertNotRollover();

  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
  await onRollover();
  await interaction.editReply("Newsletter posted!");
}

export function init() {
  kolClient.on("rollover", () => {
    void discordClient.alert("Rollover is complete");
  });

  kolClient.on("rollover", () => {
    void (async () => {
      try {
        await checkStore();
        await onRollover();
      } catch (error) {
        await discordClient.alert(
          "Failed to post newsletter after rollover",
          undefined,
          error,
        );
      }
    })();
  });
}
