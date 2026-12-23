import { expect, test, vi } from "vitest";

import { fakeContext } from "../utils/testing.ts";
import { init } from "./newsletter.ts";

test("announces rollover and alerts if the newsletter fails", async () => {
  const on = vi.fn();
  const alert = vi.fn();
  const failure = new Error("Discord is down");

  init(
    fakeContext({
      config: { GUILD_ID: "guild" },
      kol: { on, mrStore: { getCurrentItems: vi.fn(async () => []) } },
      db: { mrStore: { getMrStoreItemByName: vi.fn() } },
      discord: { alert, guilds: { fetch: vi.fn().mockRejectedValue(failure) } },
    }),
  );

  for (const [event, handler] of on.mock.calls) {
    expect(event).toBe("rollover");
    handler();
  }

  expect(alert).toHaveBeenCalledWith("Rollover is complete");
  await vi.waitFor(() =>
    expect(alert).toHaveBeenCalledWith(
      "Failed to post newsletter after rollover",
      undefined,
      failure,
    ),
  );
});
