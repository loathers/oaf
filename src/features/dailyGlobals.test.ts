import { describe, expect, test, vi } from "vitest";

import { parseSocp } from "./dailyGlobals.js";

vi.mock("../clients/kol.js", () => ({ kolClient: {}, getMallPrice: vi.fn() }));
vi.mock("../clients/discord.js", () => ({ discordClient: {} }));

describe("parseSocp", () => {
  test("Reads the stored item and price", () => {
    expect(parseSocp('{"itemId":11,"price":250}')).toEqual({
      itemId: 11,
      price: 250,
    });
  });

  test("Rejects a value of the wrong shape", () => {
    expect(() => parseSocp('{"itemId":"11"}')).toThrow();
  });
});
