import { InteractionContextType } from "discord.js";
import { expect, test } from "vitest";

import { COMMANDS } from "./index.ts";

// These need the member's roles or the server itself, so they are hidden in DMs rather than failing there.
const GUILD_ONLY = [
  "admin",
  "daily",
  "rename",
  "role",
  "Tag message",
  "whitelist",
  "unwhitelist",
];

test.each(GUILD_ONLY)("%s is only offered in the server", (name) => {
  const command = COMMANDS.find((c) => c.data.name === name);
  expect(command?.data.toJSON().contexts).toEqual([
    InteractionContextType.Guild,
  ]);
});
