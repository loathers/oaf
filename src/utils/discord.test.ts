import type { Guild } from "discord.js";
import { describe, expect, test } from "vitest";

import { isAtLeastRole } from "./discord.ts";

function fakeGuild({
  rolePosition,
  memberPosition,
}: {
  rolePosition: number | null;
  memberPosition: number | null;
}) {
  return {
    roles: {
      fetch: async () =>
        rolePosition === null ? null : { position: rolePosition },
      comparePositions: (a: { position: number }, b: { position: number }) =>
        a.position - b.position,
    },
    members: {
      fetch: async () => {
        if (memberPosition === null) throw new Error("Unknown Member");
        return { roles: { highest: { position: memberPosition } } };
      },
    },
  } as unknown as Guild;
}

describe("isAtLeastRole", () => {
  test("allows members at the role", async () => {
    const guild = fakeGuild({ rolePosition: 5, memberPosition: 5 });
    expect(await isAtLeastRole(guild, "user", "role")).toBe(true);
  });

  test("allows members above the role", async () => {
    const guild = fakeGuild({ rolePosition: 5, memberPosition: 6 });
    expect(await isAtLeastRole(guild, "user", "role")).toBe(true);
  });

  test("refuses members below the role", async () => {
    const guild = fakeGuild({ rolePosition: 5, memberPosition: 4 });
    expect(await isAtLeastRole(guild, "user", "role")).toBe(false);
  });

  test("refuses everyone when the role is missing", async () => {
    const guild = fakeGuild({ rolePosition: null, memberPosition: 6 });
    expect(await isAtLeastRole(guild, "user", "role")).toBe(false);
  });

  test("refuses users who have left the guild", async () => {
    const guild = fakeGuild({ rolePosition: 5, memberPosition: null });
    expect(await isAtLeastRole(guild, "user", "role")).toBe(false);
  });
});
