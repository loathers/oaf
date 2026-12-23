import { inspect } from "node:util";
import { codeBlock, inlineCode } from "discord.js";

import { initCommands } from "./commands/dispatch.ts";
import { loadConfig } from "./config.ts";
import { createContext } from "./context.ts";
import { initFeatures } from "./features/index.ts";
import { startApiServer } from "./server/index.ts";
import { waitForPendingRetries } from "./utils/general.ts";

async function main() {
  const ctx = createContext(loadConfig());
  const { discord, dol, kol, scheduler } = ctx;

  console.log("Starting API server");
  startApiServer(ctx);

  console.log("Downloading data of loathing");
  await dol.load();
  if (dol.loaded) {
    console.log("All data of loathing downloaded.");
  } else {
    console.warn("data-of-loathing unavailable, starting in degraded mode.");
    await discord.alert(
      "Started in degraded mode: data-of-loathing unavailable. Item/monster lookups will not work until the next successful reload.",
    );
  }

  console.log("Starting bot.");
  const { user } = await discord.start();
  console.log(`Logged in as ${user.tag}!`);

  console.log("Loading commands and syncing relevant data");
  await initCommands(ctx);
  await initFeatures(ctx);

  await kol.startChatBot();

  const shutdown = async (signal: string) => {
    await scheduler.stop();
    await waitForPendingRetries();
    await discord.alert(`${inlineCode("oaf")} shutting down (${signal})`);
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  process.on("uncaughtException", (err) => {
    void discord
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

    void discord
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
