import * as fs from "node:fs/promises";
import * as path from "node:path";
import { vi } from "vitest";

import type { Context } from "../context.ts";
import type { ThingKol } from "../things/Thing.ts";

export async function loadFixture(dirname: string, name: string) {
  const file = path.join(dirname, `__fixtures__/${name}`);
  return await fs.readFile(file, { encoding: "utf-8" });
}

export function respondWith<T extends string | Record<string, unknown>>(
  data: T,
) {
  return {
    status: 200,
    statusText: "SUCCESS",
    config: {},
    headers: {},
    data,
  };
}

export async function respondWithFixture(dirname: string, name: string) {
  return respondWith(await loadFixture(dirname, name));
}

export function fakeKol(overrides: Partial<ThingKol> = {}): ThingKol {
  return {
    getItemDescription: vi.fn().mockResolvedValue({ blueText: "" }),
    getEffectDescription: vi.fn().mockResolvedValue({ blueText: "" }),
    getSkillDescription: vi.fn().mockResolvedValue({ blueText: "" }),
    getMallPrice: vi.fn(),
    isRollover: () => false,
    ...overrides,
  };
}

// Some discord.js classes override valueOf, which no plain fake object matches
type DeepPartial<T> = {
  [K in Exclude<keyof T, "valueOf">]?: T[K] extends (
    ...args: never[]
  ) => unknown
    ? T[K]
    : DeepPartial<T[K]>;
};

/**
 * A Context holding only the given fakes. Anything a test doesn't supply is
 * missing, so code under test that reaches for it fails loudly.
 */
export function fakeContext(overrides: DeepPartial<Context> = {}): Context {
  return overrides as Context;
}
