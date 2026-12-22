import { blockQuote, inlineCode } from "discord.js";
import type { KmailMessage } from "kol.js/domains/KmailMailbox";

import { discordClient } from "../clients/discord.js";
import { displayCase, kolClient } from "../clients/kol.js";
import { handleGreenboxKmail } from "./greenboxKmail.js";

async function depositGorf(message: KmailMessage) {
  const gorfEntry = [...message.items.entries()].find(
    ([item]) => item.name === "bag of GORF",
  );
  if (!gorfEntry) return;
  const [gorfBag, kmailQuantity] = gorfEntry;
  const inventory = await kolClient.inventory.get();
  const quantity = inventory.get(gorfBag) ?? kmailQuantity;
  await displayCase.deposit(gorfBag, quantity);
}

async function onKmail(message: KmailMessage) {
  console.log(
    `Received Kmail from ${message.who.id}: "${message.msg.substring(0, 15)}"${message.msg.length > 15 ? "..." : ""}`,
  );
  if (message.msg.startsWith("GREENBOX:"))
    return await handleGreenboxKmail(message);
  await depositGorf(message);
  const alert = [
    `Received ${message.valentine ? "valentine" : "kmail"} from ${inlineCode(`${message.who.name} (#${message.who.id})`)}`,
  ];
  if (message.msg) alert.push(blockQuote(message.msg));
  if (message.meat) alert.push(`${message.meat} Meat`);
  if (message.items.size)
    alert.push(
      `${[...message.items.entries()].map(([item, qty]) => `${item.name} x ${qty}`).join(", ")}`,
    );
  await discordClient.alert(alert.join("\n"));
}

export function init() {
  kolClient.on("kmail", (message) => void onKmail(message));
}
