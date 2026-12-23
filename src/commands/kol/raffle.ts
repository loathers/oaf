import {
  type ChatInputCommandInteraction,
  MessageFlags,
  messageLink,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";
import { postRaffleOnRollover, prizesDrawn } from "../../lib/raffle.ts";

export const data = new SlashCommandBuilder()
  .setName("raffle")
  .setDescription("See today's raffle prizes and yesterday's winners");

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  ctx.kol.assertNotRollover();

  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
  const { daynumber } = await ctx.kol.fetchStatus();
  const raffle = await ctx.db.raffles.findRaffle(Number(daynumber));

  if (!raffle) {
    // Nothing is recorded until the prizes are drawn, so posting now would
    // post again on every /raffle until then
    if (!prizesDrawn(await ctx.kol.raffle.getRaffle())) {
      await interaction.editReply(
        "Today's prizes haven't been drawn yet. Try again in a bit!",
      );
      return;
    }

    // If the rollover post didn't work for whatever reason, just run it now
    await interaction.editReply(
      "Hey, thanks! Rollover post was missing so I'll post it now",
    );
    await postRaffleOnRollover(ctx);
    return;
  }

  await interaction.editReply(
    `Results were posted here ${messageLink(ctx.config.RAFFLE_CHANNEL_ID, raffle.messageId, ctx.config.GUILD_ID)}`,
  );
}
