import { readdir } from "node:fs/promises";
import { expect, test } from "vitest";

import { COMMANDS } from "./index.js";

const INFRASTRUCTURE = ["index.ts", "dispatch.ts"].map(
  (f) => `${import.meta.dirname}/${f}`,
);

test("Every command module is registered", async () => {
  const files = (
    await readdir(import.meta.dirname, { recursive: true, withFileTypes: true })
  )
    .filter((f) => f.isFile() && /(?<!\.test)\.ts$/.test(f.name))
    .map((f) => `${f.parentPath}/${f.name}`)
    .filter((f) => !INFRASTRUCTURE.includes(f));

  const modules = await Promise.all(files.map((f) => import(f)));
  for (const [i, module] of modules.entries()) {
    expect(COMMANDS, files[i]).toContain(module);
  }
});

test("Command names are unique", () => {
  const names = COMMANDS.map((c) => c.data.name);
  expect(new Set(names).size).toBe(names.length);
});
