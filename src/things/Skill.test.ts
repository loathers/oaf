import { Skill as DolSkill } from "data-of-loathing";
import { beforeAll, expect, test, vi } from "vitest";

import { testDb } from "../__fixtures__/testDb.ts";
import { fakeKol } from "../utils/testing.ts";
import { Skill } from "./Skill.ts";

const blueText = vi.fn().mockResolvedValue({ blueText: "" });
const kol = fakeKol({ getSkillDescription: blueText });

let overloadSkill: Skill;
let impetuousSkill: Skill;

beforeAll(async () => {
  const client = await testDb;
  const em = client.query;
  overloadSkill = new Skill(
    await em.findOneOrFail(DolSkill, { id: 7017 }, { populate: ["modifiers"] }),
    kol,
  );
  impetuousSkill = new Skill(
    await em.findOneOrFail(DolSkill, { id: 4015 }, { populate: ["modifiers"] }),
    kol,
  );
});

test("Can describe a Skill with no bluetext", async () => {
  blueText.mockReturnValueOnce({ blueText: "" });
  const description = await overloadSkill.getDescription();
  expect(description).toBe(
    ["**Combat Skill**", "(Skill 7017)", "Cost: 100mp"].join("\n"),
  );
});

test("Can describe a Skill with bluetext", async () => {
  blueText.mockReturnValueOnce({ blueText: "Makes Sauce Potions last longer" });
  const description = await impetuousSkill.getDescription();
  expect(description).toBe(
    [
      "**Passive Skill**",
      "(Skill 4015)",
      "",
      "Makes Sauce Potions last longer",
    ].join("\n"),
  );
});
