import { add } from "date-fns";
import {
  afterEach,
  assert,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

import { fakeContext, fakeInteraction } from "../../utils/testing.ts";
import { execute, parseDuration } from "./remind.ts";

describe("Parsing", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("Can parse rollover from midnight", () => {
    vi.setSystemTime(new Date(Date.UTC(2000, 1, 1)));

    expect(parseDuration("rollover")).toEqual({
      hours: 3,
      minutes: 30,
    });
  });

  test("Can parse rollover from midday", () => {
    vi.setSystemTime(new Date(Date.UTC(2000, 1, 1, 12)));

    expect(parseDuration("rollover")).toEqual({
      hours: 15,
      minutes: 30,
    });
  });

  test("Can parse rollover from rollover", () => {
    vi.setSystemTime(new Date(Date.UTC(2000, 1, 1, 3, 30)));

    expect(parseDuration("rollover")).toEqual({
      days: 1,
    });
  });

  test("Can parse custom duration string", () => {
    vi.setSystemTime(new Date(2000, 1, 1));

    expect(parseDuration("2w3d5m")).toEqual({
      weeks: 2,
      days: 3,
      minutes: 5,
    });
  });

  test("Can use custom duration string", () => {
    vi.setSystemTime(new Date(2000, 1, 1));

    const duration = parseDuration("1d");
    assert(duration);
    expect(add(new Date(), duration)).toEqual(new Date(2000, 1, 2));
  });
});

describe("/remind", () => {
  const createReminder = vi.fn();
  const ctx = fakeContext({ db: { reminders: { createReminder } } });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2000, 1, 1)));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function remind(
    options: { when: string; reminder?: string },
    sendable = true,
  ) {
    const fake = fakeInteraction({ options, user: { id: "user" } });
    Object.assign(fake.interaction, {
      guildId: "guild",
      channel: { isSendable: () => sendable },
    });
    fake.reply.mockResolvedValue({ resource: { message: { id: "reply" } } });
    await execute(fake.interaction, ctx);
    return fake;
  }

  test("stores the reminder and says when it'll fire", async () => {
    const { reply } = await remind({ when: "1d2h", reminder: "do the thing" });

    const reminderDate = new Date(Date.UTC(2000, 1, 2, 2));
    expect(reply).toHaveBeenCalledWith({
      content: `Okay, I'll remind you <t:${reminderDate.getTime() / 1000}:R>.`,
      withResponse: true,
    });
    expect(createReminder).toHaveBeenCalledWith({
      guildId: "guild",
      channelId: "channel",
      userId: "user",
      interactionReplyId: "reply",
      messageContents: "do the thing",
      reminderDate,
    });
  });

  test("has a default reminder message", async () => {
    await remind({ when: "5m" });

    expect(createReminder).toHaveBeenCalledWith(
      expect.objectContaining({ messageContents: "Time's up!" }),
    );
  });

  test("refuses an unparseable time", async () => {
    const { reply } = await remind({ when: "tomorrow" });

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content:
          'You must supply a time to wait in the form of "1w2d3h4m5s" or "rollover".',
      }),
    );
    expect(createReminder).not.toHaveBeenCalled();
  });

  test("accepts a reminder of the maximum length", async () => {
    await remind({ when: "5m", reminder: "a".repeat(128) });

    expect(createReminder).toHaveBeenCalled();
  });

  test("refuses an overly long reminder", async () => {
    const { reply } = await remind({ when: "5m", reminder: "a".repeat(129) });

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content: "Maximum reminder length is 128 characters.",
      }),
    );
    expect(createReminder).not.toHaveBeenCalled();
  });

  test("refuses when oaf couldn't post in the channel later", async () => {
    const { reply } = await remind({ when: "5m" }, false);

    expect(reply).toHaveBeenCalledWith(
      expect.objectContaining({
        content:
          "It doesn't look possible for oaf to respond to this request when the time comes",
      }),
    );
    expect(createReminder).not.toHaveBeenCalled();
  });
});
