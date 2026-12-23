import * as fs from "node:fs/promises";
import * as path from "node:path";
import { vi } from "vitest";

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
