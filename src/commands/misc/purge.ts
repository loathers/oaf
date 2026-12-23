import {
  type ChatInputCommandInteraction,
  type Message,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";

const BULK_DELETE_MAX_AGE = 14 * 24 * 60 * 60 * 1000;

export const data = new SlashCommandBuilder()
  .setName("purge")
  .setDescription("Purges the last <count> messages from me in this channel.")
  .addIntegerOption((option) =>
    option
      .setName("count")
      .setDescription("Quantity of messages to purge (default 1)")
      .setRequired(false)
      .setMinValue(1),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
  const channel = interaction.channel;

  if (!channel) {
    await interaction.editReply(
      "You have to perform this action from within a channel.",
    );
    return;
  }

  if (!("messages" in channel) || channel.isDMBased()) {
    await interaction.editReply(
      "The channel type supplied does not support purging.",
    );
    return;
  }

  const quantity = interaction.options.getInteger("count", false) || 1;

  const messagesToDelete: Message[] = [];

  const messages = await channel.messages.fetch();

  for (const message of messages
    .sorted((a, b) => b.createdTimestamp - a.createdTimestamp)
    .values()) {
    // If we have queued enough messages for deletion, end the loop
    if (messagesToDelete.length >= quantity) break;

    // Only consider messages from OAF
    if (message.author.id !== ctx.discord.user?.id) continue;

    // If the message is a slash command interaction, was it was initiated by the user?
    const originator = message.interactionMetadata?.user.id;
    if (originator === interaction.user.id) {
      messagesToDelete.push(message);
      continue;
    }

    // Otherwise, if the message is a reply, was it a reply to the user?
    if (message.mentions.repliedUser?.id === interaction.user.id) {
      messagesToDelete.push(message);
    }
  }

  // Discord refuses to bulk delete messages older than two weeks
  const cutoff = Date.now() - BULK_DELETE_MAX_AGE;
  const isRecent = (m: Message) => m.createdTimestamp > cutoff;

  await channel.bulkDelete(messagesToDelete.filter(isRecent).map((m) => m.id));
  for (const message of messagesToDelete.filter((m) => !isRecent(m))) {
    await message.delete();
  }

  await interaction.editReply("Purge complete");
}
