import type { KmailMessage } from "kol.js/domains/KmailMailbox";
import type { Context } from "../context.ts";

export async function handleGreenboxKmail(ctx: Context, message: KmailMessage) {
  // Remove spaces - KoL adds weird spaces to long messages.
  const text = message.msg.replace(/ /g, "").slice(9);

  switch (text) {
    case "WIPE":
      await wipe(ctx, message.who.id);
      break;
    default:
      await update(ctx, message.who.id, message.who.name, text);
      break;
  }
}

async function update(
  ctx: Context,
  playerId: number,
  playerName: string,
  greenboxString: string,
) {
  try {
    const response = await ctx.greenbox.update(
      playerId,
      playerName,
      greenboxString,
    );
    console.log(
      `Updated greenbox for player ${playerId} (${playerName})`,
      response,
    );
  } catch (error) {
    await ctx.discord.alert(
      "Error processing greenbox submission",
      undefined,
      `Failed to update greenbox for player ${playerId}: ${error instanceof Error ? error.message : JSON.stringify(error)}`,
    );
    await ctx.kol.kmail.send(
      playerId,
      "There was an error processing your greenbox submission",
    );
  }
}

async function wipe(ctx: Context, playerId: number) {
  try {
    const response = await ctx.greenbox.wipe(playerId);
    console.log(`Wiped greenbox for player ${playerId}`, response);
    await ctx.kol.kmail.send(
      playerId,
      "At your request, your public greenbox profile, if it existed, has been removed",
    );
  } catch (error) {
    await ctx.discord.alert(
      "Error processing greenbox wipe request",
      undefined,
      `Failed to wipe greenbox for player ${playerId}: ${String(error)}`,
    );
    await ctx.kol.kmail.send(
      playerId,
      "There was an error processing your greenbox wipe request",
    );
  }
}
