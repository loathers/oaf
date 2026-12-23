import { add, type Duration, intervalToDuration } from "date-fns";
import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
  TimestampStyles,
  time,
} from "discord.js";
import { LoathingDate } from "kol.js";
import type { Context } from "../../context.ts";

const OAF_DURATION_PATTERN =
  /^(?:(?<weeks>\d+)w)?(?:(?<days>\d+)d)?(?:(?<hours>\d+)h)?(?:(?<minutes>\d+)m)?(?:(?<seconds>\d+)s)?$/;

export function parseDuration(input: string): Duration | null {
  if (input === "rollover") {
    const now = new Date();
    return intervalToDuration({
      start: now,
      end: LoathingDate.getNextRollover(now),
    });
  }

  const match = OAF_DURATION_PATTERN.exec(input);
  if (!match?.groups) return null;

  return {
    weeks: Number(match.groups.weeks) || undefined,
    days: Number(match.groups.days) || undefined,
    hours: Number(match.groups.hours) || undefined,
    minutes: Number(match.groups.minutes) || undefined,
    seconds: Number(match.groups.seconds) || undefined,
  };
}

export const data = new SlashCommandBuilder()
  .setName("remind")
  .setDescription("Sets a reminder")
  .addStringOption((option) =>
    option
      .setName("when")
      .setDescription(
        'When to remind you (In either the form "1w2d3h4m5s" or "rollover")',
      )
      .setRequired(true),
  )
  .addStringOption((option) =>
    option
      .setName("reminder")
      .setDescription("What to remind you")
      .setRequired(false),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const when = interaction.options.getString("when", true);
  const reminderText =
    interaction.options.getString("reminder") || "Time's up!";

  if (reminderText.length > 128) {
    return void (await interaction.reply({
      content: "Maximum reminder length is 128 characters.",
      flags: [MessageFlags.Ephemeral],
    }));
  }

  const duration = parseDuration(when);

  if (!duration) {
    return void (await interaction.reply({
      content:
        'You must supply a time to wait in the form of "1w2d3h4m5s" or "rollover".',
      flags: [MessageFlags.Ephemeral],
    }));
  }

  const reminderDate = add(new Date(), duration);

  if (!interaction?.channel?.isSendable()) {
    return void (await interaction.reply({
      content:
        "It doesn't look possible for oaf to respond to this request when the time comes",
      flags: [MessageFlags.Ephemeral],
    }));
  }

  const reply = await interaction.reply({
    content: `Okay, I'll remind you ${time(
      reminderDate,
      TimestampStyles.RelativeTime,
    )}.`,
    withResponse: true,
  });

  await ctx.db.reminders.createReminder({
    guildId: interaction.guildId,
    channelId: interaction.channelId,
    userId: interaction.user.id,
    interactionReplyId: reply.resource?.message?.id ?? null,
    messageContents: reminderText,
    reminderDate,
  });
}
