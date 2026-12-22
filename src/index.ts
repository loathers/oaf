import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as url from "node:url";
import { inspect } from "node:util";
import { blockQuote, codeBlock, Events, inlineCode } from "discord.js";

import { dataOfLoathingClient } from "./clients/dataOfLoathing.js";
import {
  type CommandHandler,
  discordClient,
  type InteractionHandler,
  type ModalHandler,
} from "./clients/discord.js";
import { displayCase, kolClient } from "./clients/kol.js";
import { handleGreenboxKmail } from "./features/greenboxKmail.js";
import { startApiServer } from "./server/index.js";
import { waitForPendingRetries } from "./utils/general.js";

async function* walk(dir: string): AsyncGenerator<string> {
  for await (const d of await fs.opendir(dir)) {
    const entry = path.join(dir, d.name);
    if (d.isDirectory()) yield* walk(entry);
    else if (d.isFile()) yield entry;
  }
}

function isCommandHandler(value: object): value is CommandHandler {
  return "data" in value && "execute" in value;
}

function isModalHandler(value: object): value is ModalHandler {
  return "customId" in value && "handle" in value;
}

function isInteractionHandler(value: object): value is InteractionHandler {
  return (
    "init" in value && typeof (value as InteractionHandler).init === "function"
  );
}

async function registerHandler(
  imported: unknown,
  filePath: string,
): Promise<boolean> {
  if (typeof imported !== "object" || imported === null) return false;

  let handled = false;

  if (isCommandHandler(imported)) {
    discordClient.commands.set(imported.data.name, imported);
    handled = true;
  }

  if (isModalHandler(imported)) {
    discordClient.modals.set(imported.customId, imported);
    handled = true;
  }

  if (isInteractionHandler(imported)) {
    try {
      await imported.init();
    } catch (error) {
      console.error(`Init failed for ${filePath}:`, error);
    }
    handled = true;
  }

  return handled;
}

async function loadSlashCommands() {
  const commandsPath = url.fileURLToPath(
    new URL("./commands", import.meta.url),
  );
  for await (const filePath of walk(commandsPath)) {
    if (!/(?<!\.test)\.[jt]s$/.test(filePath)) continue;
    const command: unknown = await import(filePath);

    if (!(await registerHandler(command, filePath))) {
      await discordClient.alert(
        `Unusable file found in command directory ${filePath}`,
      );
    }
  }

  const commands = [...discordClient.commands.values()].map((c) =>
    c.data.toJSON(),
  );
  await discordClient.registerApplicationCommands(commands);
  console.log(`Loaded ${commands.length} commands`);
}

async function main() {
  console.log("Starting API server");
  startApiServer();

  console.log("Downloading data of loathing");
  await dataOfLoathingClient.load();
  if (dataOfLoathingClient.loaded) {
    console.log("All data of loathing downloaded.");
  } else {
    console.warn("data-of-loathing unavailable, starting in degraded mode.");
    await discordClient.alert(
      "Started in degraded mode: data-of-loathing unavailable. Item/monster lookups will not work until the next successful reload.",
    );
  }

  console.log("Loading commands and syncing relevant data");
  await loadSlashCommands();

  // Start chatbot
  await kolClient.startChatBot();

  // Tell us when you're online!
  discordClient.on(Events.ClientReady, ({ user }) => {
    console.log(`Logged in as ${user.tag}!`);
  });

  // Register message logger
  discordClient.on(Events.MessageCreate, (message) => {
    if (message.content.length === 0) return;
    console.log(
      `[${new Date(message.createdTimestamp).toLocaleTimeString()}]`,
      message.inGuild() ? `#${message.channel.name}` : "DM",
      `${message.author.username}:`,
      `"${message.content}"`,
    );
  });

  kolClient.on("kmail", (message) => {
    void (async () => {
      console.log(
        `Received Kmail from ${message.who.id}: "${message.msg.substring(0, 15)}"${message.msg.length > 15 ? "..." : ""}`,
      );
      if (message.msg.startsWith("GREENBOX:"))
        return await handleGreenboxKmail(message);
      const gorfEntry = [...message.items.entries()].find(
        ([item]) => item.name === "bag of GORF",
      );
      if (gorfEntry) {
        const [gorfBag, kmailQuantity] = gorfEntry;
        const inventory = await kolClient.inventory.get();
        const quantity = inventory.get(gorfBag) ?? kmailQuantity;
        await displayCase.deposit(gorfBag, quantity);
      }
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
    })();
  });

  console.log("Starting bot.");
  discordClient.start();

  const shutdown = async (signal: string) => {
    await waitForPendingRetries();
    await discordClient.alert(`${inlineCode("oaf")} shutting down (${signal})`);
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  process.on("uncaughtException", (err) => {
    // Transient database connection drops - the pool replaces dead connections
    if (
      err instanceof Error &&
      err.message === "Connection terminated unexpectedly"
    ) {
      return;
    }

    void discordClient
      .alert(
        `${inlineCode("oaf")} crashed: ${describeError(err)}`,
        undefined,
        err,
      )
      .then(() => process.exit(1));
  });

  process.on("unhandledRejection", (reason) => {
    // Transient Discord REST timeouts
    if (reason instanceof DOMException && reason.name === "AbortError") {
      return;
    }

    void discordClient
      .alert(
        `${inlineCode("oaf")} crashed (unhandled rejection): ${describeError(reason)}`,
        undefined,
        reason,
      )
      .then(() => process.exit(1));
  });
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return codeBlock(inspect(error, { colors: false, depth: 4 }));
  }

  return String(error);
}

await main();
