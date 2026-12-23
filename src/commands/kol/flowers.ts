import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { Context } from "../../context.ts";
import { checkPrices, createPriceEmbed } from "../../features/flowerAlerts.ts";

export const data = new SlashCommandBuilder()
  .setName("flowers")
  .setDescription(
    "Set reminders for price thresholds in the tulip market (from TTT).",
  )
  .addSubcommand((subcommand) =>
    subcommand.setName("check").setDescription("Check the current prices"),
  )
  .addSubcommand((subcommand) =>
    subcommand
      .setName("manage")
      .setDescription(
        "Manage your alert price. Can also be used to set or remove (price 0)",
      )
      .addIntegerOption((option) =>
        option
          .setName("price")
          .setDescription("Price for which you want to be alerted.")
          .setRequired(true)
          .setMinValue(0),
      ),
  );

const numberFormat = new Intl.NumberFormat();

export async function execute(
  interaction: ChatInputCommandInteraction,
  ctx: Context,
) {
  const subcommand = interaction.options.getSubcommand();

  switch (subcommand) {
    case "check": {
      return await replyWithFlowerPrices(ctx, interaction);
    }
    case "manage":
      return await manageAlerts(ctx, interaction);
    default:
      return await interaction.reply({
        content:
          "Invalid subcommand. It shouldn't be possible to see this message. Please report it.",
        flags: [MessageFlags.Ephemeral],
      });
  }
}

async function replyWithFlowerPrices(
  ctx: Context,
  interaction: ChatInputCommandInteraction,
) {
  await interaction.deferReply();

  const prices = await checkPrices(ctx);

  if (!prices) {
    return void (await interaction.editReply(
      "Could not read the flower prices. Please try again later.",
    ));
  }

  const embed = createPriceEmbed(prices);
  return await interaction.editReply({ embeds: [embed] });
}

async function manageAlerts(
  ctx: Context,
  interaction: ChatInputCommandInteraction,
) {
  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

  const price = interaction.options.getInteger("price", true);

  const player = await ctx.db.players.findPlayerByDiscordId(
    interaction.user.id,
  );

  if (!player) {
    return void (await interaction.editReply(
      "You need to link your account first.",
    ));
  }

  if (price === 0) {
    await ctx.db.flowers.deleteFlowerAlert(player.playerId);
    return void (await interaction.editReply("Removed your price alert."));
  }

  await ctx.db.flowers.upsertFlowerAlert(player.playerId, price);

  return await interaction.editReply(
    `You will be alerted when the price of a tulip is at or above ${numberFormat.format(price)} Meat.`,
  );
}
