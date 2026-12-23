import type { KmailMessage } from "kol.js/domains/KmailMailbox";

import { discordClient } from "../clients/discord.ts";
import { greenboxClient } from "../clients/greenbox.ts";
import { kolClient } from "../clients/kol.ts";

export async function handleGreenboxKmail(message: KmailMessage) {
  // Remove spaces - KoL adds weird spaces to long messages.
  const text = message.msg.replace(/ /g, "").slice(9);

  switch (text) {
    case "WIPE":
      await wipe(message.who.id);
      break;
    default:
      await update(message.who.id, message.who.name, text);
      break;
  }
}

async function update(
  playerId: number,
  playerName: string,
  greenboxString: string,
) {
  try {
    const response = await greenboxClient.update(
      playerId,
      playerName,
      greenboxString,
    );
    console.log(
      `Updated greenbox for player ${playerId} (${playerName})`,
      response,
    );
  } catch (error) {
    await discordClient.alert(
      "Error processing greenbox submission",
      undefined,
      `Failed to update greenbox for player ${playerId}: ${error instanceof Error ? error.message : JSON.stringify(error)}`,
    );
    await kolClient.kmail.send(
      playerId,
      "There was an error processing your greenbox submission",
    );
  }
}

async function wipe(playerId: number) {
  try {
    const response = await greenboxClient.wipe(playerId);
    console.log(`Wiped greenbox for player ${playerId}`, response);
    await kolClient.kmail.send(
      playerId,
      "At your request, your public greenbox profile, if it existed, has been removed",
    );
  } catch (error) {
    await discordClient.alert(
      "Error processing greenbox wipe request",
      undefined,
      `Failed to wipe greenbox for player ${playerId}: ${String(error)}`,
    );
    await kolClient.kmail.send(
      playerId,
      "There was an error processing your greenbox wipe request",
    );
  }
}
