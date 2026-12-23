import { blockQuote, inlineCode } from "discord.js";
import type { KmailMessage } from "kol.js/domains/KmailMailbox";
import type { Context } from "../context.ts";
import { handleGreenboxKmail } from "./greenboxKmail.ts";

async function depositGorf(ctx: Context, message: KmailMessage) {
  const gorfEntry = [...message.items.entries()].find(
    ([item]) => item.name === "bag of GORF",
  );
  if (!gorfEntry) return;
  const [gorfBag, kmailQuantity] = gorfEntry;
  const inventory = await ctx.kol.inventory.get();
  const quantity = inventory.get(gorfBag) ?? kmailQuantity;
  await ctx.kol.displayCase.deposit(gorfBag, quantity);
}

async function onKmail(ctx: Context, message: KmailMessage) {
  console.log(
    `Received Kmail from ${message.who.id}: "${message.msg.substring(0, 15)}"${message.msg.length > 15 ? "..." : ""}`,
  );
  if (message.msg.startsWith("GREENBOX:"))
    return await handleGreenboxKmail(ctx, message);
  await depositGorf(ctx, message);
  const alert = [
    `Received ${message.valentine ? "valentine" : "kmail"} from ${inlineCode(`${message.who.name} (#${message.who.id})`)}`,
  ];
  if (message.msg) alert.push(blockQuote(message.msg));
  if (message.meat) alert.push(`${message.meat} Meat`);
  if (message.items.size)
    alert.push(
      `${[...message.items.entries()].map(([item, qty]) => `${item.name} x ${qty}`).join(", ")}`,
    );
  await ctx.discord.alert(alert.join("\n"));
}

export function init(ctx: Context) {
  ctx.kol.on("kmail", (message) => void onKmail(ctx, message));
}
