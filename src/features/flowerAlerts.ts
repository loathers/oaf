import { milliseconds } from "date-fns";
import type { FlowerPrices } from "kol.js/domains/FloralMercantileExchange";
import { createEmbed } from "../clients/discord.ts";
import type { Context } from "../context.ts";

const numberFormat = new Intl.NumberFormat();

const CHECK_DURATION = { minutes: 1 };

export function createPriceEmbed(prices: FlowerPrices) {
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

export async function checkPrices(ctx: Context) {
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
