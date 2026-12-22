import { readdir } from "node:fs/promises";
import { expect, test, vi } from "vitest";

// Some commands read config while being imported
vi.mock("../config.js", () => ({
  config: new Proxy({}, { get: () => "" }),
}));

const { COMMANDS } = await import("./index.js");

test("Every command module is registered", async () => {
  const files = (
    await readdir(import.meta.dirname, { recursive: true, withFileTypes: true })
  )
    .filter((f) => f.isFile() && /(?<!\.test)\.ts$/.test(f.name))
    .map((f) => `${f.parentPath}/${f.name}`)
    .filter((f) => f !== `${import.meta.dirname}/index.ts`);

  const modules = await Promise.all(files.map((f) => import(f)));
  for (const [i, module] of modules.entries()) {
    expect(COMMANDS, files[i]).toContain(module);
  }
});

test("Command names are unique", () => {
  const names = COMMANDS.map((c) => c.data.name);
  expect(new Set(names).size).toBe(names.length);
});
