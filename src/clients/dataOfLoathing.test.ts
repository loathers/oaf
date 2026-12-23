import { Monster as DolMonster } from "data-of-loathing";
import { beforeAll, describe, expect, test, vi } from "vitest";

import { testDb } from "../__fixtures__/testDb.ts";
import { Monster } from "../things/Monster.ts";
import { fakeKol } from "../utils/testing.ts";
import { DataOfLoathingClient, type GameDataSource } from "./dataOfLoathing.ts";
import { WikiClient } from "./wiki.ts";

function createDolClient(client: GameDataSource = unavailableSource()) {
  return new DataOfLoathingClient(fakeKol(), new WikiClient(), client);
}

function unavailableSource() {
  const fail = () => Promise.reject(new Error("network error"));
  return {
    load: vi.fn(fail),
    reload: vi.fn(fail),
    get query(): GameDataSource["query"] {
      throw new Error("not loaded");
    },
  };
}

function localSource(client: Awaited<typeof testDb>): GameDataSource {
  return {
    load: () => client.load(),
    reload: () => client.load(),
    get query() {
      return client.query;
    },
  };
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
    const client = createDolClient();
    await expect(client.load()).resolves.toBeUndefined();
  });

  test("loaded is false after a failed load", async () => {
    const client = createDolClient();
    await client.load();
    expect(client.loaded).toBe(false);
  });

  test("loaded is true after a successful load", async () => {
    const realClient = await testDb;
    const client = createDolClient(localSource(realClient));
    await client.load();
    expect(client.loaded).toBe(true);
  }, 15000);

  test("reload() does not retry within an hour after a failed load", async () => {
    const source = unavailableSource();
    const client = createDolClient(source);
    await client.load();
    const result = await client.reload();
    expect(result).toBe(false);
    expect(source.load).toHaveBeenCalledTimes(1);
    expect(source.reload).not.toHaveBeenCalled();
  });

  test("reload() asks the source for newer data after an hour", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const source = unavailableSource();
      const client = createDolClient(source);
      await client.load();
      vi.setSystemTime(Date.now() + 60 * 60 * 1000 + 1);
      await expect(client.reload()).resolves.toBe(true);
      expect(source.reload).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Reloading", () => {
  const HOUR = 60 * 60 * 1000;
  const SEAL_CLUBBING_CLUB = 1;

  async function loadedClient(reload: () => Promise<void>) {
    const source = { ...localSource(await testDb), reload };
    const client = createDolClient(source);
    await client.load();
    vi.setSystemTime(Date.now() + HOUR + 1);
    return client;
  }

  test("keeps answering lookups while a reload is running", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const { promise, resolve } = Promise.withResolvers<void>();
      const client = await loadedClient(() => promise);

      const reloading = client.reload();
      expect(client.findItemById(SEAL_CLUBBING_CLUB)?.name).toBe(
        "seal-clubbing club",
      );
      expect(client.loaded).toBe(true);

      resolve();
      await expect(reloading).resolves.toBe(true);
      expect(client.findItemById(SEAL_CLUBBING_CLUB)?.name).toBe(
        "seal-clubbing club",
      );
    } finally {
      vi.useRealTimers();
    }
  }, 30000);

  test("keeps the old data when a reload fails", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const client = await loadedClient(() =>
        Promise.reject(new Error("network error")),
      );

      await client.reload();
      expect(client.loaded).toBe(true);
      expect(client.findItemById(SEAL_CLUBBING_CLUB)?.name).toBe(
        "seal-clubbing club",
      );
    } finally {
      vi.useRealTimers();
    }
  }, 30000);
});
