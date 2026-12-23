import { Effect as DolEffect, Monster as DolMonster } from "data-of-loathing";
import { DiabolicPizzaCube } from "kol.js/domains/DiabolicPizzaCube";
import { beforeAll, describe, expect, test, vi } from "vitest";

import { testDb } from "../__fixtures__/testDb.ts";
import { fakeKol } from "../utils/testing.ts";
import { Effect } from "./Effect.ts";
import { Monster } from "./Monster.ts";

const blueText = vi.fn().mockResolvedValue({ blueText: "" });
const kol = fakeKol({ getEffectDescription: blueText });

let pastaEffect: Effect;
let avatarEffect: Effect;
let barMonster: Monster;

beforeAll(async () => {
  const client = await testDb;
  const em = client.query;
  pastaEffect = new Effect(
    await em.findOneOrFail(DolEffect, { id: 23 }, { populate: ["modifiers"] }),
    kol,
  );
  avatarEffect = new Effect(
    await em.findOneOrFail(
      DolEffect,
      { id: 1888 },
      { populate: ["modifiers"] },
    ),
    kol,
  );
  barMonster = new Monster(
    await em.findOneOrFail(
      DolMonster,
      { id: 202 },
      { populate: ["drops.item"] },
    ),
  );
});

describe("Effect descriptions", () => {
  test("Can describe an Effect", async () => {
    vi.spyOn(DiabolicPizzaCube, "lettersFor").mockResolvedValueOnce({
      letters: "PAST",
      options: 2,
    });
    blueText.mockResolvedValueOnce({ blueText: "Mysticality +2" });
    const description = await pastaEffect.getDescription();
    expect(description).toBe(
      [
        "**Effect**",
        "(Effect 23)",
        "Mysticality +2",
        "",
        "Pizza: PAST (1 in 2)",
      ].join("\n"),
    );
  });

  test("Can describe an avatar effect", async () => {
    vi.spyOn(DiabolicPizzaCube, "lettersFor").mockResolvedValueOnce(null);
    blueText.mockResolvedValueOnce({
      blueText: "Makes you look like a skeleton",
    });
    const description = await avatarEffect.getDescription();
    expect(description).toBe(
      [
        "**Effect**",
        "(Effect 1888)",
        "Makes you look like a skeleton",
        "",
        "Ineligible for pizza, wishes, or hookahs.",
      ].join("\n"),
    );
  });
});

describe("Hashcodes", () => {
  test("Can create a reliable hashcode for Effect", () => {
    expect(pastaEffect.hashcode()).toBe("Effect:23");
  });

  test("Compares by thing type", () => {
    expect(pastaEffect.hashcode()).not.toEqual(barMonster.hashcode());
  });
});
