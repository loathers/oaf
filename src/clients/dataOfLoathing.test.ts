import { createClient, Monster as DolMonster } from "data-of-loathing";
import { beforeAll, describe, expect, test, vi } from "vitest";

import { testDb } from "../__fixtures__/testDb.ts";
import { Monster } from "../things/Monster.ts";
import { fakeKol } from "../utils/testing.ts";
import { DataOfLoathingClient } from "./dataOfLoathing.ts";
import { WikiClient } from "./wiki.ts";

function createDolClient(client = createClient()) {
  return new DataOfLoathingClient(fakeKol(), new WikiClient(), client);
}

let hermit: Monster;

beforeAll(async () => {
  const client = await testDb;
  const dolMonster = await client.query.findOneOrFail(
    DolMonster,
    { id: 1781 },
    { populate: ["drops.item"] },
  );
  hermit = new Monster(dolMonster);
});

describe("Wiki link", () => {
  test("Hermit", () => {
    const link = createDolClient().getWikiLink(hermit);
    expect(link).toBe("https://wiki.kingdomofloathing.com/Monster:1781");
  });
});

describe("Degraded mode", () => {
  test("load() does not throw when data source is unavailable", async () => {
    const mockClient = createClient();
    vi.spyOn(mockClient, "load").mockRejectedValue(new Error("network error"));
    const client = createDolClient(mockClient);
    await expect(client.load()).resolves.toBeUndefined();
  });

  test("loaded is false after a failed load", async () => {
    const mockClient = createClient();
    vi.spyOn(mockClient, "load").mockRejectedValue(new Error("network error"));
    const client = createDolClient(mockClient);
    await client.load();
    expect(client.loaded).toBe(false);
  });

  test("loaded is true after a successful load", async () => {
    const realClient = await testDb;
    const client = createDolClient(realClient);
    await client.load();
    expect(client.loaded).toBe(true);
  }, 15000);

  test("reload() does not retry within an hour after a failed load", async () => {
    const mockClient = createClient();
    const mockLoad = vi
      .spyOn(mockClient, "load")
      .mockRejectedValue(new Error("network error"));
    const client = createDolClient(mockClient);
    await client.load();
    const result = await client.reload();
    expect(result).toBe(false);
    expect(mockLoad).toHaveBeenCalledTimes(1);
  });
});
