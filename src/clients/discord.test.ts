import { Partials } from "discord.js";
import { expect, test } from "vitest";

import { DiscordClient } from "./discord.ts";

test("hears about members leaving even if they were never cached", () => {
  const client = new DiscordClient({
    clientId: "client",
    token: "token",
    alertsChannelId: "alerts",
    guildId: "guild",
    debug: true,
  });
  expect(client.options.partials).toContain(Partials.GuildMember);
  void client.destroy();
});
