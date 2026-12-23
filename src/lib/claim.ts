import { bypassAsString } from "@otplib/plugin-base32-alt";
import { crypto } from "@otplib/plugin-crypto-node";
import { generate, verify } from "@otplib/totp";
import { type GuildMember, inlineCode } from "discord.js";
import type { Context } from "../context.ts";

export const intDiv = (num: number, div: number) =>
  [Math.floor(num / div), num % div] as [quotient: number, remainder: number];

export const playerSecret = (salt: string, playerId: number) =>
  `${salt}-${playerId}`.padEnd(16, "0");

export const TOTP_PERIOD = 120;

const totpOptions = (salt: string, playerId: number) => ({
  secret: playerSecret(salt, playerId),
  period: TOTP_PERIOD,
  crypto,
  base32: bypassAsString,
});

export async function generatePlayer(salt: string, playerId: number) {
  const token = await generate(totpOptions(salt, playerId));
  return Number(`${playerId}${token}`).toString(16);
}

export async function checkPlayer(salt: string, input: string) {
  const decoded = parseInt(input, 16);
  const [playerId, token] = intDiv(decoded, 1e6);
  const verification = await verify({
    ...totpOptions(salt, playerId),
    token: token.toString().padStart(6, "0"),
    epochTolerance: [TOTP_PERIOD, 0],
  });
  return [playerId, verification.valid] as [playerId: number, valid: boolean];
}

export async function processClaim(
  ctx: Context,
  token: string,
  discordId: string,
  member: GuildMember,
): Promise<string | null> {
  const [playerId, valid] = await checkPlayer(ctx.config.SALT, token);

  if (!valid) {
    return `That code is invalid. Hopefully it timed out and you're not being a naughty little ${member.user.username}`;
  }

  const player = await ctx.kol.players.fetch(playerId);

  if (!player) return null;

  const previouslyClaimedCount = await ctx.db.players.clearDiscordId(discordId);
  await ctx.db.players.claimPlayer(
    playerId,
    player.name,
    discordId,
    player.createdDate,
  );

  const role = await member.guild.roles.fetch(ctx.config.VERIFIED_ROLE_ID);

  if (role) {
    await member.roles.add(role);
  }

  const previous =
    previouslyClaimedCount > 0
      ? " Any previous link will have been removed."
      : "";

  return `Your Discord account has been successfully linked with ${inlineCode(`${player.name} (#${player.id})`)}.${previous}`;
}
