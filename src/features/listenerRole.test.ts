import { Collection } from "discord.js";
import { expect, test, vi } from "vitest";

import { fakeContext } from "../utils/testing.ts";
import { init } from "./listenerRole.ts";

const GUILD_ID = "guild";
const everyone = { id: GUILD_ID };
const listener = { id: "listener" };

function member(id: string, roles: { id: string }[]) {
  return {
    id,
    roles: {
      // discord.js always includes @everyone in a member's roles
      cache: new Collection([everyone, ...roles].map((r) => [r.id, r])),
      add: vi.fn(),
    },
  };
}

test("gives the listener role to every member with no roles at startup", async () => {
  const roleless = member("roleless", []);
  const withRole = member("withRole", [{ id: "other" }]);
  const alert = vi.fn();

  init(
    fakeContext({
      config: { GUILD_ID, LISTENER_ROLE_ID: listener.id },
      discord: {
        on: vi.fn(),
        alert,
        guilds: {
          fetch: vi.fn().mockResolvedValue({
            id: GUILD_ID,
            roles: { fetch: vi.fn(async () => listener) },
            members: {
              cache: new Collection([
                [roleless.id, roleless],
                [withRole.id, withRole],
              ]),
            },
          }),
        },
      },
    }),
  );

  await vi.waitFor(() =>
    expect(alert).toHaveBeenCalledWith(
      "Added listener role to 1 listener(s) who had no roles.",
    ),
  );
  expect(roleless.roles.add).toHaveBeenCalledWith(listener);
  expect(withRole.roles.add).not.toHaveBeenCalled();
});
