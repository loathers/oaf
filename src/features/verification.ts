import { getRemainingTime } from "@otplib/totp";
import {
  type Client,
  DiscordAPIError,
  Events,
  type GuildMember,
  hyperlink,
  type Message,
  type PartialGuildMember,
  RESTJSONErrorCodes,
} from "discord.js";
import type { Context } from "../context.ts";
import { generatePlayer, processClaim, TOTP_PERIOD } from "../lib/claim.ts";

async function synchroniseRoles(ctx: Context, client: Client) {
  const guild = await client.guilds.fetch(ctx.config.GUILD_ID);

  const role = await guild.roles.fetch(ctx.config.VERIFIED_ROLE_ID);

  if (!role) {
    await ctx.discord.alert(
      `Verified role (${ctx.config.VERIFIED_ROLE_ID}) cannot be found`,
    );
    return;
  }

  const playersWithDiscordId = await ctx.db.players.getVerifiedPlayers();
  for (const member of role.members.values()) {
    const index = playersWithDiscordId.findIndex(
      (p) => p.discordId === member.user.id,
    );
    if (index < 0) {
      await member.roles.remove(role);
    } else {
      playersWithDiscordId.splice(index, 1);
    }
  }

  for (const missing of playersWithDiscordId) {
    try {
      const member = await guild.members.fetch(missing.discordId);
      await member.roles.add(role);
    } catch (error) {
      if (
        error instanceof DiscordAPIError &&
        error.code === RESTJSONErrorCodes.UnknownMember
      ) {
        // User has left the guild, remove their verification
        await ctx.db.players.setPlayerDiscordId(missing.playerId, null);
        await ctx.discord.alert(
          `Whomever was verified to player account ${missing.playerName} (#${missing.playerId}) left the server at some point, removing their verification`,
        );
        continue;
      }
      throw error;
    }
  }
}

async function onMessage(ctx: Context, message: Message) {
  if (message.author.bot) return;
  const member = message.member;
  if (!member) return;

  const opening = "/claim ";
  if (!message.content.startsWith(opening)) return;
  const token = message.content.slice(opening.length);
  if (!token) return;

  let deleted = true;
  try {
    await message.delete();
  } catch {
    deleted = false;
  }

  const dm = await member.user.createDM();

  const deleteStatus = deleted
    ? "I've deleted it"
    : `I tried to delete it but couldn't - you should ${hyperlink("delete it yourself", message.url)}`;

  await dm.send(
    `Looks like you accidentally sent your claim token as a plain message. ${deleteStatus}. I'll do my best with what you've given me.`,
  );

  const result = await processClaim(ctx, token, member.user.id, member);

  await dm.send(
    result ??
      "Unable to find the player associated with that token. Try again, and remember to use the /claim slash command next time rather than sending a message. You can always use slash commands with me in our DM here!",
  );
}

async function removeVerification(
  ctx: Context,
  member: GuildMember | PartialGuildMember,
) {
  const player = await ctx.db.players.findPlayerByDiscordId(member.id);

  if (!player) return;

  await ctx.db.players.setPlayerDiscordId(player.playerId, null);

  await ctx.discord.alert(
    `${member.user.username} has just left the server, so we removed their verification to player account ${player.playerName} (#${player.playerId})`,
  );
}

export function init(ctx: Context) {
  ctx.kol.on("whisper", (whisper) => {
    void (async () => {
      if (whisper.msg.trim() !== "claim") return;

      const playerId = whisper.who.id;

      const token = await generatePlayer(ctx.config.SALT, playerId);

      await ctx.kol.chat.send(
        playerId,
        `Your token is ${token} (expires in ${getRemainingTime(undefined, TOTP_PERIOD) + 120} seconds)`,
      );
    })();
  });

  void synchroniseRoles(ctx, ctx.discord);
  ctx.discord.on(
    Events.GuildMemberRemove,
    (member) => void removeVerification(ctx, member),
  );
  ctx.discord.on(
    Events.MessageCreate,
    (message) => void onMessage(ctx, message),
  );
}
