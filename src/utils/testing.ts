import * as fs from "node:fs/promises";
import * as path from "node:path";
import type {
  AutocompleteInteraction,
  ChatInputCommandInteraction,
} from "discord.js";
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

type OptionValue = string | number | boolean | null;

type FakeInteractionInit = {
  /** Option values by name; anything missing reads as null */
  options?: Record<string, OptionValue>;
  subcommand?: string;
  focused?: string;
  user?: { id: string; username?: string };
  member?: unknown;
  guild?: unknown;
  channelId?: string;
};

/**
 * A slash command or autocomplete interaction with the parts commands touch.
 * The reply methods are returned alongside it so tests can assert on them.
 */
export function fakeInteraction<
  T extends
    | ChatInputCommandInteraction
    | AutocompleteInteraction = ChatInputCommandInteraction,
>(init: FakeInteractionInit = {}) {
  const option = (name: string) => init.options?.[name] ?? null;

  const reply = vi.fn();
  const deferReply = vi.fn();
  const editReply = vi.fn();
  const followUp = vi.fn();
  const respond = vi.fn();

  const interaction = {
    user: { username: "user", ...(init.user ?? { id: "1" }) },
    member: init.member ?? null,
    guild: init.guild ?? null,
    channelId: init.channelId ?? "channel",
    deferred: false,
    replied: false,
    inCachedGuild: () => init.member !== undefined,
    inGuild: () => init.guild !== undefined,
    options: {
      getString: option,
      getInteger: option,
      getNumber: option,
      getBoolean: option,
      getSubcommand: () => init.subcommand,
      getFocused: () => init.focused ?? "",
    },
    reply,
    deferReply,
    editReply,
    followUp,
    respond,
  };

  return {
    interaction: interaction as unknown as T,
    reply,
    deferReply,
    editReply,
    followUp,
    respond,
  };
}
