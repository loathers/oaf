import {
  bold,
  type ChatInputCommandInteraction,
  roleMention,
  SlashCommandBuilder,
} from "discord.js";
import { JoinClanError } from "kol.js";
import type { Context } from "../../context.ts";
import { DUNGEON_RUNNING_CLANS } from "../../features/dungeonClans.ts";
import { pluralize } from "../../utils/general.ts";

async function constructDreadStatusMessage(ctx: Context): Promise<{
  pingableClans: string[];
  messages: string[];
}> {
  const pingableClans: string[] = [];

  const messages = await Promise.all(
    DUNGEON_RUNNING_CLANS.map(async (clan) => {
      const raid = await ctx.kol.dreadsylvania.getRaid(clan.id);
      const overview = raid.getOverview();

      const skills =
        overview.castle.remaining > 0 ? overview.remainingSkills : 0;

      const capacitorString = overview.capacitor
        ? `${pluralize(skills, "skill")} left`
        : "Needs capacitor";

      if (
        overview.capacitor &&
        !overview.remainingSkills &&
        (["forest", "village", "castle"] as const).every(
          (zone) => overview[zone].remaining <= 10,
        )
      ) {
        pingableClans.push(clan.name);
      }

      return `${bold(clan.name)}: ${overview.forest.remaining}/${overview.village.remaining}/${
        overview.castle.remaining
      } (${capacitorString})`;
    }),
  );

  return { pingableClans, messages };
}

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  ctx.kol.assertNotRollover();

  await interaction.deferReply();

  try {
    const dreadStatus = (await constructDreadStatusMessage(ctx)).messages;

    await interaction.editReply({
      content: null,
      embeds: [
        {
          title: "Dread Status",
          description: dreadStatus.join("\n"),
        },
      ],
    });
  } catch (error) {
    if (error instanceof JoinClanError) {
      await ctx.discord.alert("Unable to join clan", interaction, error);
      await interaction.editReply(
        `I was unable to join that clan: ${error.message}`,
      );
      return;
    }
    await ctx.discord.alert("Unknown error", interaction, error);
    await interaction.editReply(
      "I was unable to fetch clan status due to an unexpected error.",
    );
  }
}

export const data = new SlashCommandBuilder()
  .setName("status")
  .setDescription(
    "Get the current status of all monitored Dreadsylvania instances.",
  );

export function init(ctx: Context) {
  ctx.kol.on("rollover", () => {
    void (async () => {
      try {
        const { messages, pingableClans } =
          await constructDreadStatusMessage(ctx);
        const channel = ctx.discord.guild?.channels.cache.get(
          ctx.config.DUNGEON_CHANNEL_ID,
        );
        if (!channel?.isTextBased()) {
          await ctx.discord.alert("No clan dungeon channel found");
        } else {
          await channel.send({
            ...(pingableClans.length
              ? {
                  content: `${roleMention(ctx.config.DUNGEON_MASTER_ROLE_ID)}, looks like ${pingableClans.join(" and ")} ${pingableClans.length === 1 ? "is" : "are"} ready to rock (and roll).`,
                }
              : {}),
            embeds: [
              {
                title: "Dread Status",
                description: messages.join("\n"),
              },
            ],
            allowedMentions: {
              roles: [ctx.config.DUNGEON_MASTER_ROLE_ID],
            },
          });
        }
      } catch (error) {
        await ctx.discord.alert(
          "Failed to post dread status after rollover",
          undefined,
          error,
        );
      }
    })();
  });
}
