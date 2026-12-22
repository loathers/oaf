import type { Interaction } from "discord.js";
import { RolloverError } from "kol.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

const { alert, execute, ignoreButton } = vi.hoisted(() => ({
  alert: vi.fn(),
  execute: vi.fn(),
  ignoreButton: vi.fn(),
}));

vi.mock("../clients/discord.js", () => ({ discordClient: { alert } }));
vi.mock("../features/crowdsource.js", () => ({
  IGNORE_BUTTON_PREFIX: "ignore:",
  handleIgnoreButton: ignoreButton,
}));
vi.mock("./index.js", () => ({
  COMMANDS: [{ data: { name: "roll" }, execute }],
}));

const { handleInteraction } = await import("./dispatch.js");

function slashInteraction(commandName: string) {
  return {
    commandName,
    deferred: false,
    replied: false,
    isButton: () => false,
    isChatInputCommand: () => true,
    isContextMenuCommand: () => false,
    isAutocomplete: () => false,
    isRepliable: () => true,
    reply: vi.fn(),
  };
}

function buttonInteraction(customId: string) {
  return {
    customId,
    deferred: false,
    replied: false,
    isButton: () => true,
    reply: vi.fn(),
  };
}

describe("handleInteraction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("Runs the named command", async () => {
    const interaction = slashInteraction("roll");
    await handleInteraction(interaction as unknown as Interaction);
    expect(execute).toHaveBeenCalledWith(interaction);
    expect(alert).not.toHaveBeenCalled();
  });

  test("Alerts about an unknown command", async () => {
    const interaction = slashInteraction("nope");
    await handleInteraction(interaction as unknown as Interaction);
    expect(alert).toHaveBeenCalled();
    expect(interaction.reply).toHaveBeenCalled();
  });

  test("Explains rollover without alerting", async () => {
    execute.mockRejectedValueOnce(new RolloverError());
    const interaction = slashInteraction("roll");
    await handleInteraction(interaction as unknown as Interaction);
    expect(alert).not.toHaveBeenCalled();
    expect(interaction.reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.stringContaining("rollover"),
      }),
    );
  });

  test("Routes a button by its custom ID prefix", async () => {
    const interaction = buttonInteraction("ignore:123");
    await handleInteraction(interaction as unknown as Interaction);
    expect(ignoreButton).toHaveBeenCalledWith(interaction);
  });

  test("Ignores buttons it has no handler for", async () => {
    const interaction = buttonInteraction("other:123");
    await handleInteraction(interaction as unknown as Interaction);
    expect(ignoreButton).not.toHaveBeenCalled();
    expect(interaction.reply).not.toHaveBeenCalled();
  });

  test("Replies when a button handler fails", async () => {
    ignoreButton.mockRejectedValueOnce(new Error("boom"));
    const interaction = buttonInteraction("ignore:123");
    await handleInteraction(interaction as unknown as Interaction);
    expect(alert).toHaveBeenCalled();
    expect(interaction.reply).toHaveBeenCalled();
  });
});
