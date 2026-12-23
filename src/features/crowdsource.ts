import {
  ActionRowBuilder,
  ButtonBuilder,
  type ButtonInteraction,
  ButtonStyle,
  MessageFlags,
  userMention,
} from "discord.js";
import { LoathingDate } from "kol.js";

import type { SubmissionSummary } from "../clients/database/dailies.ts";
import type { Context } from "../context.ts";
import {
  CONSENSUS_THRESHOLD,
  DAILY_GLOBALS,
  updateGlobalsMessage,
} from "../lib/dailyGlobals.ts";

function isInquorateUnanimous(summary: SubmissionSummary) {
  return summary.topCount === summary.totalCount;
}

function isQuorateConsensus(summary: SubmissionSummary) {
  return summary.topCount >= CONSENSUS_THRESHOLD;
}

const CROWDSOURCED_KEY_SET: Set<string> = new Set(
  DAILY_GLOBALS.filter((k) => k.crowdsourced).map((k) => k.key),
);

export function parseSubmission(msg: string) {
  const cleaned = msg.replaceAll("\u200B", "").replaceAll("&#8203;", "");
  const colonIndex = cleaned.indexOf(":");
  if (colonIndex < 1) return null;
  const key = cleaned.slice(0, colonIndex).trim().toLowerCase();
  const value = cleaned.slice(colonIndex + 1).trim();
  if (!key || !value) return null;
  if (!CROWDSOURCED_KEY_SET.has(key)) return null;
  return { key, value };
}

function formatDissenter(d: {
  playerName: string;
  discordId: string | null;
  value: string;
}) {
  const mention = d.discordId ? ` (${userMention(d.discordId)})` : "";
  return `- ${d.playerName}${mention}: ${d.value}`;
}

export const IGNORE_BUTTON_PREFIX = "ignore-crowdsource:";

function ignoreButtonsFor(
  dissenters: { playerId: number; playerName: string }[],
): ActionRowBuilder<ButtonBuilder>[] {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let i = 0; i < dissenters.length; i += 5) {
    rows.push(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        dissenters
          .slice(i, i + 5)
          .map((d) =>
            new ButtonBuilder()
              .setCustomId(`${IGNORE_BUTTON_PREFIX}${d.playerId}`)
              .setLabel(`Ignore ${d.playerName}`)
              .setStyle(ButtonStyle.Danger),
          ),
      ),
    );
  }
  return rows;
}

export async function handleIgnoreButton(
  interaction: ButtonInteraction,
  ctx: Context,
) {
  if (!interaction.inCachedGuild()) {
    await interaction.reply({
      flags: [MessageFlags.Ephemeral],
      content: "This can only be done in a guild.",
    });
    return;
  }

  const roleToCompare = await interaction.guild.roles.fetch(
    ctx.config.EXTENDED_TEAM_ROLE_ID,
  );
  if (!roleToCompare) {
    await interaction.reply({
      flags: [MessageFlags.Ephemeral],
      content: "Could not find the required role.",
    });
    return;
  }

  const canAct = interaction.guild.roles.comparePositions(
    interaction.member.roles.highest,
    roleToCompare,
  );
  if (canAct < 0) {
    await interaction.reply({
      flags: [MessageFlags.Ephemeral],
      content: "Only moderators can ignore crowdsourcing players.",
    });
    return;
  }

  const playerId = parseInt(
    interaction.customId.slice(IGNORE_BUTTON_PREFIX.length),
    10,
  );
  await ctx.db.dailies.setCrowdsourcingIgnored(playerId, true);
  await interaction.update({ components: [] });
  await interaction.followUp({
    flags: [MessageFlags.Ephemeral],
    content: `Player #${playerId} will be ignored for crowdsourcing alerts.`,
  });
}

export async function handleSubmission(
  ctx: Context,
  playerId: number,
  playerName: string,
  msg: string,
  time = new Date(),
) {
  const parsed = parseSubmission(msg);
  if (!parsed) return;

  const { key, value } = parsed;

  const gameday = LoathingDate.gameDayFromRealDate(time);

  await ctx.db.players.upsertPlayerInfo(playerId, playerName);
  await ctx.db.dailies.upsertDailySubmission(key, value, playerId, gameday);

  // Reactively clear old submissions from previous days
  await ctx.db.dailies.clearDailySubmissions(gameday);

  const summary = await ctx.db.dailies.getSubmissionSummaryForKey(key, gameday);
  if (!summary) return;

  if (isQuorateConsensus(summary)) {
    const existing = await ctx.db.dailies.getDaily(key, gameday);
    await ctx.db.dailies.upsertDaily(key, gameday, summary.value, true);

    // True if this is a new quorate consensus, a changed value, or an
    // inquorate preliminary value that just crossed the threshold
    const justFormed =
      !existing ||
      existing.value !== summary.value ||
      !existing.thresholdReached;

    if (justFormed) {
      const dissenters = await ctx.db.dailies.getDissentersForKey(
        key,
        gameday,
        summary.value,
      );
      const activeDissenters = dissenters.filter(
        (d) => !d.crowdsourcingIgnored,
      );
      if (activeDissenters.length > 0) {
        await ctx.discord.alert({
          content: `Consensus reached for **${key}** = \`${summary.value}\` (${summary.topCount} votes). Dissenters:\n${activeDissenters.map(formatDissenter).join("\n")}`,
          components: ignoreButtonsFor(activeDissenters),
        });
      }
      await updateGlobalsMessage(ctx);
    } else if (value !== summary.value) {
      if (await ctx.db.dailies.isPlayerIgnoredForCrowdsourcing(playerId))
        return;
      const player = await ctx.kol.players.resolve(playerId);
      const playerDisplay = player?.name ?? playerName;
      await ctx.discord.alert({
        content: `Disagreeing submission for **${key}**: ${playerDisplay} (#${playerId}) submitted \`${value}\` (consensus is \`${summary.value}\`)`,
        components: ignoreButtonsFor([{ playerId, playerName: playerDisplay }]),
      });
    }
  } else if (isInquorateUnanimous(summary)) {
    // Inquorate but unanimous: store as preliminary value
    const existing = await ctx.db.dailies.getDaily(key, gameday);
    await ctx.db.dailies.upsertDaily(key, gameday, summary.value, false);
    if (!existing || existing.value !== summary.value) {
      await updateGlobalsMessage(ctx);
    }
  } else {
    // Inquorate with dissent: remove any preliminary value
    await ctx.db.dailies.deleteDaily(key, gameday);
    await updateGlobalsMessage(ctx);
  }
}

export function init(ctx: Context) {
  ctx.kol.on("whisper", (whisper) => {
    void handleSubmission(
      ctx,
      whisper.who.id,
      whisper.who.name,
      whisper.msg,
      whisper.time,
    );
  });

  ctx.kol.on("rollover", (time) => {
    const gameday = LoathingDate.gameDayFromRealDate(time);
    void ctx.db.dailies.clearDailySubmissions(gameday);
  });
}
