import { Events, type Guild, Partials } from "discord.js";
import { expect, test, vi } from "vitest";

import { DiscordClient } from "./discord.ts";

function createClient() {
  return new DiscordClient({
    clientId: "client",
    token: "token",
    alertsChannelId: "alerts",
    guildId: "guild",
    debug: true,
  });
}

test("hears about members leaving even if they were never cached", () => {
  const client = createClient();
  expect(client.options.partials).toContain(Partials.GuildMember);
  void client.destroy();
});

test("loads every member of the server when starting", async () => {
  const client = createClient();
  const fetchMembers = vi.fn();
  vi.spyOn(client.guilds.cache, "get").mockReturnValue({
    members: { fetch: fetchMembers },
  } as unknown as Guild);
  vi.spyOn(client.channels, "fetch").mockResolvedValue(null);
  vi.spyOn(client, "login").mockImplementation(async () => {
    client.emit(Events.ClientReady, client as never);
    return "token";
  });

  await client.start();

  expect(client.guilds.cache.get).toHaveBeenCalledWith("guild");
  expect(fetchMembers).toHaveBeenCalledWith();
  void client.destroy();
});
