import { ComponentType } from "discord.js";
import { describe, expect, test, vi } from "vitest";

import { fakeContext } from "../utils/testing.ts";
import {
  GLOBALS_COMPONENT_ID,
  parseSocp,
  updateGlobalsMessage,
} from "./dailyGlobals.ts";

describe("parseSocp", () => {
  test("Reads the stored item and price", () => {
    expect(parseSocp('{"itemId":11,"price":250}')).toEqual({
      itemId: 11,
      price: 250,
    });
  });

  test("Rejects a value of the wrong shape", () => {
    expect(() => parseSocp('{"itemId":"11"}')).toThrow();
  });
});

describe("updateGlobalsMessage", () => {
  test("replaces only the globals in the newsletter", async () => {
    const title = {
      type: ComponentType.TextDisplay,
      id: 1,
      content: "# Title",
    };
    const globals = {
      type: ComponentType.TextDisplay,
      id: GLOBALS_COMPONENT_ID,
      content: "old globals",
    };
    const container = {
      type: ComponentType.Container,
      components: [title, globals],
    };
    const edit = vi.fn();
    const message = { components: [{ toJSON: () => container }], edit };

    await updateGlobalsMessage(
      fakeContext({
        config: { GUILD_ID: "guild" },
        db: {
          settings: {
            getGlobalsMessage: vi.fn().mockResolvedValue({
              messageId: "message",
              channelId: "newsletter",
            }),
          },
          dailies: { getDailiesForGameday: vi.fn().mockResolvedValue([]) },
        },
        discord: {
          guilds: {
            fetch: vi.fn().mockResolvedValue({
              channels: {
                cache: {
                  get: () => ({
                    isTextBased: () => true,
                    messages: { fetch: vi.fn().mockResolvedValue(message) },
                  }),
                },
              },
            }),
          },
        },
      }),
    );

    const [{ components }] = edit.mock.calls[0];
    const [edited] = components;
    expect(edited.components[0]).toEqual(title);
    expect(edited.components[1]).toMatchObject({
      id: GLOBALS_COMPONENT_ID,
      content: expect.stringContaining("## Globals"),
    });
  });
});
