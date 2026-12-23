import { type Client, Events, type GuildMember } from "discord.js";
import type { Context } from "../context.ts";

async function onJoinServer(ctx: Context, member: GuildMember) {
  if (!member || !("guild" in member)) return;

  const role = await member.guild.roles.fetch(ctx.config.LISTENER_ROLE_ID);
  if (!role) {
    await ctx.discord.alert(
      `Failed to grant member ${member.displayName} the Listener role because role doesn't exist`,
    );
    return;
  }
  await member.roles.add(role, "Member added upon joining server");
}

async function synchroniseRoles(ctx: Context, client: Client) {
  const guild = await client.guilds.fetch(ctx.config.GUILD_ID);

  const role = await guild.roles.fetch(ctx.config.LISTENER_ROLE_ID);

  if (!role) {
    await ctx.discord.alert("Listener role doesn't exist");
    return;
  }

  const results = await Promise.all(
    guild.members.cache
      // A member's roles always include @everyone, which shares the guild's id.
      .filter((member) => member.roles.cache.every((r) => r.id === guild.id))
      .map((member) => member.roles.add(role)),
  );

  if (results.length === 0) return;

  await ctx.discord.alert(
    `Added listener role to ${results.length} listener(s) who had no roles.`,
  );
}

export function init(ctx: Context) {
  ctx.discord.on(
    Events.GuildMemberAdd,
    (member) => void onJoinServer(ctx, member),
  );

  void synchroniseRoles(ctx, ctx.discord);
}
