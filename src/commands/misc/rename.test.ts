import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./rename.ts";

const alert = vi.fn();
const oaf = { nickname: null as string | null, setNickname: vi.fn() };

const ctx = fakeContext({
  config: { EXTENDED_TEAM_ROLE_ID: "extended" },
  discord: { alert, member: oaf },
});

async function rename(name: string, roles = ["extended"], context = ctx) {
  const fake = fakeInteraction({
    options: { name },
    member: { roles: { cache: { has: (id: string) => roles.includes(id) } } },
    user: { id: "1", username: "gausie" },
  });
  await execute(fake.interaction, context);
  return fake;
}

beforeEach(() => {
  oaf.nickname = null;
  oaf.setNickname.mockImplementation(async (name: string) => {
    oaf.nickname = name;
  });
});

describe("/rename", () => {
  test("renames oaf", async () => {
    const { reply } = await rename("Toaf");

    expect(oaf.nickname).toBe("Toaf");
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({ content: "Done! My name is now Toaf" }),
    );
  });

  test("refuses members outside Extended Team", async () => {
    const { reply } = await rename("Toaf", []);

    expect(oaf.setNickname).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "You are not permitted to rename me, your beloved O.A.F.",
      }),
    );
  });

  test("alerts and apologises when the nickname doesn't stick", async () => {
    oaf.setNickname.mockImplementation(async () => {});

    const { reply } = await rename("Toaf");

    expect(alert).toHaveBeenCalledWith(
      "gausie tried to change O.A.F.'s name to Toaf, but failed!",
    );
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "Sorry, that command didn't work. My name is still my name.",
      }),
    );
  });

  test("alerts when oaf isn't a guild member", async () => {
    const { reply } = await rename(
      "Toaf",
      undefined,
      fakeContext({ config: ctx.config, discord: { alert } }),
    );

    expect(alert).toHaveBeenCalledWith("Unfortunately, O.A.F. does not exist.");
    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "Sorry, that command didn't work. My name is still my name.",
      }),
    );
  });
});
