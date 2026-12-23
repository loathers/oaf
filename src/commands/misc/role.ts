import {
  type ChatInputCommandInteraction,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";

export const data = new SlashCommandBuilder()
  .setContexts(InteractionContextType.Guild)
  .setName("role")
  .setDescription("Self-serve certain roles on the server")
  .addSubcommand((subcommand) =>
    subcommand
      .setName("alerts")
      .setDescription(
        "Toggle whether you receive listener alerts on the server",
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("subscriber")
      .setDescription(
        "Toggle whether you want to get pinged when subscriptions are rolling in the Kingdom of Loathing",
      ),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("politics")
      .setDescription(
        "Toggle whether you want to have access to our #politics-discussion channel",
      ),
  );

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

  const subcommand = interaction.options.getSubcommand();

  if (!interaction.inCachedGuild()) {
    return await interaction.editReply(
      "You can only manage your roles from within the server.",
    );
  }

  const member = interaction.member;

  switch (subcommand) {
    case "pronouns": {
      const roleId = interaction.options.getString("pronoun", true);
      const role = await member.guild.roles.fetch(roleId);

      if (!role) {
        return await interaction.editReply(
          `Relevant role(s) not found. Is this being used on the right Guild?`,
        );
      }

      const desired = !member.roles.cache.has(roleId);

      if (desired) {
        await member.roles.add(role, "Member added via slash command");
      } else {
        await member.roles.remove(role, "Member removed via slash command");
      }

      return await interaction.editReply(
        `${desired ? "Added" : "Removed"} ${
          role.name
        } pronouns from your account on this server`,
      );
    }
    case "alerts": {
      const listener = await member.guild.roles.fetch(
        ctx.config.LISTENER_ROLE_ID,
      );
      const noAlerts = await member.guild.roles.fetch(
        ctx.config.NO_ALERTS_ROLE_ID,
      );

      if (!listener || !noAlerts) {
        return await interaction.editReply(
          `Relevant role(s) not found. Is this being used on the right Guild?`,
        );
      }

      const desired = !member.roles.cache.has(ctx.config.LISTENER_ROLE_ID);

      if (desired) {
        await member.roles.add(
          ctx.config.LISTENER_ROLE_ID,
          "Member added via slash command",
        );
        await member.roles.remove(
          ctx.config.NO_ALERTS_ROLE_ID,
          'Adding "listener" automatically removes "no alerts"',
        );
      } else {
        await member.roles.remove(
          ctx.config.LISTENER_ROLE_ID,
          "Member removed via slash command",
        );
        await member.roles.add(
          ctx.config.NO_ALERTS_ROLE_ID,
          'Removing "listener" automatically adds "no alerts"',
        );
      }

      return await interaction.editReply(
        `You will ${desired ? "now" : "no longer"} receive listener alerts`,
      );
    }
    case "subscriber": {
      const subscriber = await member.guild.roles.fetch(
        ctx.config.SUBSCRIBER_ROLE_ID,
      );

      if (!subscriber) {
        return await interaction.editReply(
          `Relevant role(s) not found. Is this being used on the right Guild?`,
        );
      }

      const desired = !member.roles.cache.has(ctx.config.SUBSCRIBER_ROLE_ID);

      if (desired) {
        await member.roles.add(
          ctx.config.SUBSCRIBER_ROLE_ID,
          "Member added via slash command",
        );
      } else {
        await member.roles.remove(
          ctx.config.SUBSCRIBER_ROLE_ID,
          "Member removed via slash command",
        );
      }

      return await interaction.editReply(
        `You will ${
          desired ? "now" : "no longer"
        } receive pings when subs roll`,
      );
    }
    case "politics": {
      const politicker = await member.guild.roles.fetch(
        ctx.config.POLITICS_ROLE_ID,
      );

      if (!politicker) {
        return await interaction.editReply(
          `Relevant role(s) not found. Is this being used on the right Guild?`,
        );
      }

      const desired = !member.roles.cache.has(ctx.config.POLITICS_ROLE_ID);

      if (desired) {
        await member.roles.add(
          ctx.config.POLITICS_ROLE_ID,
          "Member added via slash command",
        );
      } else {
        await member.roles.remove(
          ctx.config.POLITICS_ROLE_ID,
          "Member removed via slash command",
        );
      }

      return await interaction.editReply(
        `You will ${
          desired ? "now" : "no longer"
        } have access to the #politics-discussion channel`,
      );
    }

    default:
      return await interaction.editReply(
        "Invalid subcommand. It shouldn't be possible to see this message. Please report it.",
      );
  }
}
