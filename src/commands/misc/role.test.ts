import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./role.ts";

const ctx = fakeContext({
  config: {
    LISTENER_ROLE_ID: "listener",
    NO_ALERTS_ROLE_ID: "noAlerts",
    SUBSCRIBER_ROLE_ID: "subscriber",
    POLITICS_ROLE_ID: "politics",
  },
});

const add = vi.fn();
const remove = vi.fn();

function fakeMember(has: string[], guildRoles: string[]) {
  return {
    guild: {
      roles: {
        fetch: async (id: string) =>
          guildRoles.includes(id) ? { id, name: id } : null,
      },
    },
    roles: { cache: { has: (id: string) => has.includes(id) }, add, remove },
  };
}

async function role(
  subcommand: string,
  {
    has = [],
    guildRoles = ["listener", "noAlerts", "subscriber", "politics"],
  }: { has?: string[]; guildRoles?: string[] } = {},
) {
  const fake = fakeInteraction({
    subcommand,
    member: fakeMember(has, guildRoles),
  });
  await execute(fake.interaction, ctx);
  return fake;
}

describe("/role", () => {
  test("turns on listener alerts, dropping no alerts", async () => {
    const { editReply } = await role("alerts", { has: ["noAlerts"] });

    expect(add).toHaveBeenCalledWith("listener", expect.any(String));
    expect(remove).toHaveBeenCalledWith("noAlerts", expect.any(String));
    expect(editReply).toHaveBeenCalledWith(
      "You will now receive listener alerts",
    );
  });

  test("turns off listener alerts, adding no alerts", async () => {
    const { editReply } = await role("alerts", { has: ["listener"] });

    expect(remove).toHaveBeenCalledWith("listener", expect.any(String));
    expect(add).toHaveBeenCalledWith("noAlerts", expect.any(String));
    expect(editReply).toHaveBeenCalledWith(
      "You will no longer receive listener alerts",
    );
  });

  test("toggles the subscriber role", async () => {
    const on = await role("subscriber");
    expect(add).toHaveBeenCalledWith("subscriber", expect.any(String));
    expect(on.editReply).toHaveBeenCalledWith(
      "You will now receive pings when subs roll",
    );

    const off = await role("subscriber", { has: ["subscriber"] });
    expect(remove).toHaveBeenCalledWith("subscriber", expect.any(String));
    expect(off.editReply).toHaveBeenCalledWith(
      "You will no longer receive pings when subs roll",
    );
  });

  test("toggles the politics role", async () => {
    const on = await role("politics");
    expect(add).toHaveBeenCalledWith("politics", expect.any(String));
    expect(on.editReply).toHaveBeenCalledWith(
      "You will now have access to the #politics-discussion channel",
    );

    const off = await role("politics", { has: ["politics"] });
    expect(remove).toHaveBeenCalledWith("politics", expect.any(String));
    expect(off.editReply).toHaveBeenCalledWith(
      "You will no longer have access to the #politics-discussion channel",
    );
  });

  test.each([
    ["alerts", ["listener"]],
    ["subscriber", []],
    ["politics", []],
  ])(
    "says when the %s role isn't in the guild",
    async (subcommand, guildRoles) => {
      const { editReply } = await role(subcommand, { guildRoles });

      expect(add).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
      expect(editReply).toHaveBeenCalledWith(
        "Relevant role(s) not found. Is this being used on the right Guild?",
      );
    },
  );

  test("explains that roles only work in the server", async () => {
    const fake = fakeInteraction({ subcommand: "alerts" });

    await execute(fake.interaction, ctx);

    expect(fake.editReply).toHaveBeenCalledWith(
      "You can only manage your roles from within the server.",
    );
  });
});
