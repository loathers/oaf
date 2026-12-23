import { milliseconds } from "date-fns";
import {
  type ChatInputCommandInteraction,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";
import type { FlowerPrices } from "kol.js/domains/FloralMercantileExchange";
import { createEmbed } from "../../clients/discord.ts";
import type { Context } from "../../context.ts";

const CHECK_DURATION = { minutes: 1 };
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

function createPriceEmbed(prices: FlowerPrices) {
  return createEmbed()
    .setTitle("🌷 The Central Loathing Floral Mercantile Exchange 🌷")
    .addFields([
      {
        name: "red tulips 🔴",
        value: numberFormat.format(prices.red),
      },
      {
        name: "white tulips ⚪",
        value: numberFormat.format(prices.white),
      },
      {
        name: "blue tulips 🔵",
        value: numberFormat.format(prices.blue),
      },
    ]);
}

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

async function checkPrices(ctx: Context) {
  let prices: FlowerPrices;
  try {
    prices = await ctx.kol.floralExchange.getPrices();
  } catch {
    return null;
  }

  const lastPrices = await ctx.db.flowers.getLatestFlowerPrices();

  // Return if we already have these prices
  if (
    lastPrices &&
    lastPrices.red === prices.red &&
    lastPrices.white === prices.white &&
    lastPrices.blue === prices.blue
  )
    return prices;

  await ctx.db.flowers.createFlowerPrices(prices);

  const alertees = await ctx.db.flowers.getTriggeredAlerts(prices);

  for (const { price, discordId } of alertees) {
    if (!discordId) continue;
    // One user with closed DMs shouldn't cost everyone after them their alert
    try {
      const user = await ctx.discord.users.fetch(discordId);
      const channel = await user.createDM();
      await channel.send({
        content: `🌷 You are receiving this alert because you asked me to notify you when a tulip is redeemable for ${price} or higher.`,
        embeds: [createPriceEmbed(prices)],
      });
    } catch (error) {
      console.warn(`Could not send flower alert to ${discordId}`, error);
    }
  }

  return prices;
}

export function init(ctx: Context) {
  ctx.scheduler.every(
    "flower prices",
    milliseconds(CHECK_DURATION),
    () => checkPrices(ctx),
    {
      skipDuringRollover: true,
    },
  );
}
