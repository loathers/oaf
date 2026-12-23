import {
  type APIModalInteractionResponseCallbackData,
  ComponentType,
  type ContextMenuCommandInteraction,
  DiscordjsError,
  DiscordjsErrorCodes,
  type ModalBuilder,
} from "discord.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { fakeContext } from "../../utils/testing.ts";
import { execute } from "./tagger.ts";

const findTagByMessage = vi.fn();
const findTagByName = vi.fn();
const deleteTag = vi.fn();
const replaceTag = vi.fn();
const getAllTagNames = vi.fn();

const ctx = fakeContext({
  config: { EXTENDED_TEAM_ROLE_ID: "extended" },
  db: {
    tags: {
      findTagByMessage,
      findTagByName,
      deleteTag,
      replaceTag,
      getAllTagNames,
    },
  },
});

const targetMessage = {
  id: "message",
  channelId: "channel",
  guildId: "guild",
  url: "https://discord.com/channels/guild/channel/message",
};

// discord.js keeps its error constructors private to the library
const CollectorError = DiscordjsError as unknown as new (
  code: DiscordjsErrorCodes,
  reason: string,
) => DiscordjsError;

function fakeSubmit(fields: { tag: string; reason?: string }) {
  const values: Record<string, string> = {
    messageTaggerTag: fields.tag,
    messageTaggerReason: fields.reason ?? "",
  };
  return {
    user: { id: "tagger" },
    deferReply: vi.fn(),
    editReply: vi.fn(),
    fields: { getTextInputValue: (id: string) => values[id] },
  };
}

function fakeMenu({
  rolePosition = 0,
  submit,
}: {
  rolePosition?: number;
  submit: ReturnType<typeof fakeSubmit> | Error;
}) {
  const reply = vi.fn();
  const showModal = vi.fn();
  const awaitModalSubmit = vi.fn(async () => {
    if (submit instanceof Error) throw submit;
    return submit;
  });

  const interaction = {
    targetId: targetMessage.id,
    targetMessage,
    isMessageContextMenuCommand: () => true,
    inCachedGuild: () => true,
    user: { id: "tagger" },
    guild: {
      members: {
        fetch: async () => ({ roles: { highest: { position: rolePosition } } }),
      },
      roles: {
        fetch: async () => ({ position: 0 }),
        comparePositions: (a: { position: number }, b: { position: number }) =>
          a.position - b.position,
      },
    },
    reply,
    showModal,
    awaitModalSubmit,
  };

  return {
    interaction: interaction as unknown as ContextMenuCommandInteraction,
    reply,
    showModal,
  };
}

async function tag(
  fields: { tag: string; reason?: string },
  rolePosition?: number,
) {
  const submit = fakeSubmit(fields);
  const menu = fakeMenu({ submit, rolePosition });
  await execute(menu.interaction, ctx);
  return { ...menu, submit };
}

function modalFrom(showModal: ReturnType<typeof vi.fn>) {
  const [modal] = showModal.mock.calls[0] as [ModalBuilder];
  return modal.toJSON() as APIModalInteractionResponseCallbackData;
}

function modalInputs(showModal: ReturnType<typeof vi.fn>) {
  return modalFrom(showModal).components.flatMap((c) =>
    c.type === ComponentType.Label
      ? [
          {
            label: c.label,
            value: "value" in c.component ? c.component.value : undefined,
          },
        ]
      : [],
  );
}

beforeEach(() => {
  findTagByMessage.mockResolvedValue(undefined);
  findTagByName.mockResolvedValue(undefined);
  getAllTagNames.mockResolvedValue([]);
});

describe("Tag message", () => {
  test("refuses members below Extended Team", async () => {
    const { reply, showModal } = await tag({ tag: "hello" }, -1);

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content:
          'This is only available for members with the role "Extended Team" or higher',
      }),
    );
    expect(showModal).not.toHaveBeenCalled();
  });

  test("tags an untagged message and refreshes the tag cache", async () => {
    const { submit, showModal } = await tag({
      tag: "Hello",
      reason: "greeting",
    });

    expect(modalFrom(showModal).custom_id).toBe("messageTagger-message");
    expect(replaceTag).toHaveBeenCalledWith(null, {
      tag: "hello",
      reason: "greeting",
      messageId: "message",
      channelId: "channel",
      guildId: "guild",
      createdBy: "tagger",
    });
    expect(getAllTagNames).toHaveBeenCalled();
    expect(submit.editReply).toHaveBeenCalledWith(
      `A [message](${targetMessage.url}) has been tagged **hello**. From now on, running \`/tag hello\` will drop a link to this message!`,
    );
  });

  test("retags a message, prefilling the modal with its current tag", async () => {
    findTagByMessage.mockResolvedValue({ tag: "old", reason: "because" });

    const { submit, showModal } = await tag({ tag: "new" });

    expect(modalInputs(showModal)).toEqual([
      { label: "Pick a short tag for this message", value: "old" },
      { label: "Context", value: "because" },
    ]);
    expect(replaceTag).toHaveBeenCalledWith(
      "old",
      expect.objectContaining({ tag: "new" }),
    );
    expect(submit.editReply).toHaveBeenCalledWith(
      expect.stringContaining("has been retagged from **old** to **new**"),
    );
  });

  test("refuses a tag name that's already in use, quoting the reason back", async () => {
    findTagByName.mockResolvedValue({ tag: "taken" });

    const { submit } = await tag({ tag: "taken", reason: "my reason" });

    expect(replaceTag).not.toHaveBeenCalled();
    expect(submit.editReply).toHaveBeenCalledWith(
      "Tag **taken** is already in use, so you'll have to try again. To save you having to retype, your reason was\n>>> my reason",
    );
  });

  test("updates the context of a message's existing tag", async () => {
    findTagByMessage.mockResolvedValue({ tag: "same", reason: "old" });
    findTagByName.mockResolvedValue({ tag: "same" });

    const { submit } = await tag({ tag: "same", reason: "new" });

    expect(replaceTag).toHaveBeenCalledWith(
      "same",
      expect.objectContaining({ tag: "same", reason: "new" }),
    );
    expect(submit.editReply).toHaveBeenCalledWith(
      expect.stringContaining("has been tagged **same**"),
    );
  });

  test("deletes the existing tag with !delete", async () => {
    findTagByMessage.mockResolvedValue({ tag: "old", reason: "" });

    const { submit } = await tag({ tag: "!DELETE" });

    expect(deleteTag).toHaveBeenCalledWith("old");
    expect(replaceTag).not.toHaveBeenCalled();
    expect(submit.editReply).toHaveBeenCalledWith(
      "Tag removed from the message that was previously tagged with **old**",
    );
  });

  test("says when there's nothing to delete", async () => {
    const { submit } = await tag({ tag: "!delete" });

    expect(deleteTag).not.toHaveBeenCalled();
    expect(submit.editReply).toHaveBeenCalledWith(
      "This message hasn't got an existing tag",
    );
  });

  test("ignores a modal that was never submitted", async () => {
    const { interaction } = fakeMenu({
      submit: new CollectorError(
        DiscordjsErrorCodes.InteractionCollectorError,
        "time",
      ),
    });

    await expect(execute(interaction, ctx)).resolves.toBeUndefined();
    expect(replaceTag).not.toHaveBeenCalled();
  });

  test("rethrows other failures waiting for the modal", async () => {
    const { interaction } = fakeMenu({ submit: new Error("boom") });

    await expect(execute(interaction, ctx)).rejects.toThrow("boom");
  });
});
