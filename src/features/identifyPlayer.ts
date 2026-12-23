import {
  type ChatInputCommandInteraction,
  FormattingPatterns,
  inlineCode,
} from "discord.js";
import type { Player } from "kol.js";
import type { Context } from "../context.ts";

export function validPlayerIdentifier(identifier: string) {
  // If a player id: a number!
  // If a username: 3 to 30 alphanumeric characters, starting with alpha, may contain underscores or spaces
  return /^([a-zA-Z][a-zA-Z0-9_ ]{2,29})|[0-9]+$/.test(identifier);
}

export async function findPlayer(
  ctx: Context,
  where: {
    playerId?: number;
    discordId?: string;
  },
) {
  return await ctx.db.players.findPlayerWithRaffleWins(where);
}

type FoundPlayer = Awaited<ReturnType<typeof findPlayer>>;

type Identification = string | [Player, FoundPlayer];

/** Thrown when a Discord user has no KoL account linked to them. */
export class UnclaimedAccountError extends Error {
  constructor(discordId: string) {
    super(`Discord user ${discordId} has not claimed a KoL account`);
    this.name = "UnclaimedAccountError";
  }
}

/** Thrown when a claimed KoL account can no longer be found in-game. */
export class PlayerNotInGameError extends Error {
  constructor(playerId: number) {
    super(`KoL player #${playerId} could not be found in-game`);
    this.name = "PlayerNotInGameError";
  }
}

const IDENTIFICATION_ERRORS = {
  other: {
    unclaimed:
      "That user hasn't claimed a KoL account, so I don't know who they are in-game.",
    notInGame:
      "That user has claimed a KoL account, but I can't find it in-game.",
  },
  self: {
    unclaimed: `You haven't claimed a KoL account, so you'll have to tell me which player you mean or link one by running ${inlineCode("/claim")}.`,
    notInGame: "You've claimed a KoL account, but I can't find it in-game.",
  },
} as const;

function describeIdentificationError(
  error: unknown,
  subject: keyof typeof IDENTIFICATION_ERRORS,
) {
  const messages = IDENTIFICATION_ERRORS[subject];

  if (error instanceof UnclaimedAccountError) return messages.unclaimed;
  if (error instanceof PlayerNotInGameError) return messages.notInGame;

  throw error;
}

async function identifyClaimedPlayer(
  ctx: Context,
  discordId: string,
): Promise<[Player, FoundPlayer]> {
  const knownPlayer = await findPlayer(ctx, { discordId });

  if (knownPlayer === null) throw new UnclaimedAccountError(discordId);

  const player = await ctx.kol.players.resolve(knownPlayer.playerId);

  if (!player) throw new PlayerNotInGameError(knownPlayer.playerId);

  return [player, knownPlayer];
}

// discord.js's pattern matches a mention anywhere in a string; we only want input that is nothing else
const MENTION = new RegExp(
  `^${FormattingPatterns.UserWithOptionalNickname.source}$`,
);

export function parseMention(input: string) {
  return MENTION.exec(input)?.groups?.id ?? null;
}

export async function identifyPlayer(
  ctx: Context,
  input: string,
): Promise<Identification> {
  const discordId = parseMention(input);

  if (discordId) {
    try {
      return await identifyClaimedPlayer(ctx, discordId);
    } catch (error) {
      return describeIdentificationError(error, "other");
    }
  }

  // Validate if the string identifies a KoL player, either as a player ID or a user name
  if (typeof input === "string" && !validPlayerIdentifier(input)) {
    return "Come now, you know that isn't a player. Can't believe you'd try and trick me like this. After all we've been through? 😔";
  }

  const player = await ctx.kol.players.resolve(input);

  if (!player)
    return `According to KoL, player ${typeof input === "number" ? "#" : ""}${input} does not exist.`;

  const knownPlayer = await findPlayer(ctx, { playerId: player.id });

  return [player, knownPlayer];
}

/** Identify the player named in the "player" option, defaulting to the caller's own claimed account. */
export async function identifyPlayerOrSelf(
  ctx: Context,
  interaction: ChatInputCommandInteraction,
): Promise<Identification> {
  const input = interaction.options.getString("player", false);

  // Mentioning yourself should read the same as leaving the option out
  if (input && parseMention(input) !== interaction.user.id)
    return await identifyPlayer(ctx, input);

  try {
    return await identifyClaimedPlayer(ctx, interaction.user.id);
  } catch (error) {
    return describeIdentificationError(error, "self");
  }
}
