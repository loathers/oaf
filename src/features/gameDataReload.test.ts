import { expect, test, vi } from "vitest";

import { fakeContext } from "../utils/testing.ts";
import { init } from "./gameDataReload.ts";

function rolloverHandler(on: ReturnType<typeof vi.fn>) {
  const [event, handler] = on.mock.calls[0];
  expect(event).toBe("rollover");
  return handler as () => void;
}

test("reloads game data after rollover", async () => {
  const on = vi.fn();
  const reload = vi.fn().mockResolvedValue(true);
  init(fakeContext({ kol: { on }, dol: { reload, loaded: true } }));

  rolloverHandler(on)();

  await vi.waitFor(() => expect(reload).toHaveBeenCalled());
});

test("alerts if game data is unavailable after reloading", async () => {
  const on = vi.fn();
  const alert = vi.fn();
  init(
    fakeContext({
      kol: { on },
      dol: { reload: vi.fn().mockResolvedValue(true), loaded: false },
      discord: { alert },
    }),
  );

  rolloverHandler(on)();

  await vi.waitFor(() =>
    expect(alert).toHaveBeenCalledWith(
      "Game data is unavailable after reloading at rollover",
    ),
  );
});
