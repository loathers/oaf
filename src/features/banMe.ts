import { blockQuote, Events, type GuildMember, type Message } from "discord.js";
import type { Context } from "../context.ts";

// Discord caps communication timeouts at 28 days.
const VERIFIED_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

async function timeoutVerified(
  ctx: Context,
  member: GuildMember,
  message: Message,
) {
  if (!member.moderatable) {
    await ctx.discord.alert(
      `Tried to time out ${member.user.tag} for posting in the autoban channel, but I couldn't.`,
    );
    return;
  }

  await member.timeout(VERIFIED_TIMEOUT_MS, "Posted in the autoban channel");
  await message.delete();

  await ctx.discord.alert(
    `Timed out ${member.user.tag} for 28 days for posting in the autoban channel.\n\n${blockQuote(message.content)}`,
  );
}

async function banUnverified(
  ctx: Context,
  member: GuildMember,
  message: Message,
) {
  if (!member.bannable) {
    await ctx.discord.alert(
      `Tried to ban ${member.user.tag} for posting in the autoban channel, but I couldn't ban them.`,
    );
    return;
  }

  const joinDate = member.joinedAt;
  const banDate = new Date();

  await member.ban({ reason: "Posted in the autoban channel" });
  await message.delete();

  if (message.channel.isSendable()) {
    await message.channel.send(
      `🪦 ${member.user.username} ${joinDate?.getFullYear() ?? "????"} - ${banDate.getFullYear()}`,
    );
  }

  await ctx.discord.alert(
    `Banned ${member.user.tag} for posting in the autoban channel.\n\n${blockQuote(message.content)}`,
  );
}

async function onMessage(ctx: Context, message: Message) {
  if (message.author.id === ctx.discord.user?.id) return;
  const member = message.member;
  if (!member) return;

  if (message.channelId !== ctx.config.BAN_ME_CHANNEL_ID) return;

  if (member.roles.cache.has(ctx.config.VERIFIED_ROLE_ID)) {
    await timeoutVerified(ctx, member, message);
    return;
  }

  await banUnverified(ctx, member, message);
}

export function init(ctx: Context) {
  if (!ctx.config.BAN_ME_CHANNEL_ID) return;
  ctx.discord.on(
    Events.MessageCreate,
    (message) => void onMessage(ctx, message),
  );
}
