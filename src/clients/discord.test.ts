import { Events, type Guild, Partials } from "discord.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { DiscordClient } from "./discord.ts";

function createClient({ debug = true } = {}) {
  return new DiscordClient({
    clientId: "client",
    token: "token",
    alertsChannelId: "alerts",
    guildId: "guild",
    debug,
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

// Alerting is the last thing a failed handler does, and handlers are fired with
// `void`, so an alert that throws reaches the unhandledRejection handler in
// index.ts and takes the whole bot down over a failed error report.
describe("alerting", () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});

  const send = vi.fn();
  const client = createClient({ debug: false });

  beforeEach(async () => {
    vi.clearAllMocks();
    await client.initAlertsChannel({ send } as never);
  });

  test("sends the alert to the alerts channel", async () => {
    await client.alert("something went wrong");

    expect(send).toHaveBeenCalledOnce();
  });

  test("survives the alerts channel refusing the message", async () => {
    send.mockRejectedValue(new Error("Missing Access"));

    await expect(client.alert("something went wrong")).resolves.toBeUndefined();
  });

  test("survives the alerts channel refusing an alert queued before startup", async () => {
    const cold = createClient({ debug: false });
    await cold.alert("something went wrong before the channel resolved");
    send.mockRejectedValue(new Error("Missing Access"));

    await expect(
      cold.initAlertsChannel({ send } as never),
    ).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledOnce();
  });
});
