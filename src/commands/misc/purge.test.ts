import { Collection } from "discord.js";
import { describe, expect, test, vi } from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute } from "./purge.ts";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

const ctx = fakeContext({ discord: { user: { id: "oaf" } } });

const bulkDelete = vi.fn();
const deleteMessage = vi.fn();

type FakeMessage = {
  id: string;
  createdTimestamp: number;
  author?: string;
  invokedBy?: string;
  repliedTo?: string;
};

function fakeChannel(messages: FakeMessage[], dm = false) {
  const collection = new Collection(
    messages.map((m) => [
      m.id,
      {
        id: m.id,
        createdTimestamp: m.createdTimestamp,
        author: { id: m.author ?? "oaf" },
        interactionMetadata: m.invokedBy ? { user: { id: m.invokedBy } } : null,
        mentions: { repliedUser: m.repliedTo ? { id: m.repliedTo } : null },
        delete: () => deleteMessage(m.id),
      },
    ]),
  );
  return {
    messages: { fetch: async () => collection },
    isDMBased: () => dm,
    bulkDelete,
  };
}

async function purge(channel: unknown, count?: number) {
  const fake = fakeInteraction({
    options: count === undefined ? {} : { count },
    user: { id: "me" },
  });
  Object.assign(fake.interaction, { channel });
  await execute(fake.interaction, ctx);
  return fake;
}

describe("/purge", () => {
  test("deletes messages too old to bulk delete one by one", async () => {
    const channel = fakeChannel([
      { id: "ancient", createdTimestamp: NOW - 15 * DAY, invokedBy: "me" },
      { id: "recent", createdTimestamp: NOW - DAY, invokedBy: "me" },
    ]);

    const { editReply } = await purge(channel, 2);

    expect(bulkDelete).toHaveBeenCalledWith(["recent"]);
    expect(deleteMessage).toHaveBeenCalledWith("ancient");
    expect(editReply).toHaveBeenCalledWith("Purge complete");
  });

  test("deletes oaf's most recent message for the user by default", async () => {
    const channel = fakeChannel([
      { id: "older", createdTimestamp: NOW + 1, invokedBy: "me" },
      { id: "newer", createdTimestamp: NOW + 2, invokedBy: "me" },
    ]);

    const { editReply } = await purge(channel);

    expect(bulkDelete).toHaveBeenCalledWith(["newer"]);
    expect(editReply).toHaveBeenCalledWith("Purge complete");
  });

  test("only deletes oaf's commands and replies for this user", async () => {
    const channel = fakeChannel([
      { id: "command", createdTimestamp: NOW + 6, invokedBy: "me" },
      { id: "reply", createdTimestamp: NOW + 5, repliedTo: "me" },
      { id: "someoneElse", createdTimestamp: NOW + 4, invokedBy: "them" },
      { id: "notOaf", createdTimestamp: NOW + 3, author: "me" },
      { id: "unrelated", createdTimestamp: 2 },
      { id: "oldest", createdTimestamp: NOW + 1, invokedBy: "me" },
    ]);

    await purge(channel, 10);

    expect(bulkDelete).toHaveBeenCalledWith(["command", "reply", "oldest"]);
  });

  test("refuses outside a channel", async () => {
    const { editReply } = await purge(null);

    expect(editReply).toHaveBeenCalledWith(
      "You have to perform this action from within a channel.",
    );
  });

  test("refuses in DMs", async () => {
    const { editReply } = await purge(fakeChannel([], true));

    expect(bulkDelete).not.toHaveBeenCalled();
    expect(editReply).toHaveBeenCalledWith(
      "The channel type supplied does not support purging.",
    );
  });
});
