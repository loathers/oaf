import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { Scheduler } from "./scheduler.ts";

describe("Scheduler", () => {
  const alert = vi.fn();
  const isRollover = vi.fn(() => false);
  let scheduler: Scheduler;

  beforeEach(() => {
    vi.useFakeTimers();
    scheduler = new Scheduler({ alert, isRollover });
  });

  afterEach(async () => {
    const stopped = scheduler.stop();
    await vi.runAllTimersAsync();
    await stopped;
    vi.useRealTimers();
  });

  test("runs a job every interval, starting after the first one", async () => {
    const job = vi.fn(async () => {});
    scheduler.every("job", 1000, job);

    expect(job).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(job).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(job).toHaveBeenCalledTimes(2);
  });

  test("runs immediately when asked", async () => {
    const job = vi.fn(async () => {});
    scheduler.every("job", 1000, job, { runImmediately: true });

    await vi.advanceTimersByTimeAsync(0);
    expect(job).toHaveBeenCalledTimes(1);
  });

  test("waits for a run to finish before timing the next", async () => {
    const job = vi.fn(
      () => new Promise<void>((resolve) => setTimeout(resolve, 5000)),
    );
    scheduler.every("job", 1000, job);

    // Starts at 1s, finishes at 6s, so the next run is due at 7s
    await vi.advanceTimersByTimeAsync(6999);
    expect(job).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(job).toHaveBeenCalledTimes(2);
  });

  test("uses the delay a job returns for its next run", async () => {
    const job = vi.fn(async () => 5000);
    scheduler.every("job", 1000, job);

    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(4999);
    expect(job).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(job).toHaveBeenCalledTimes(2);
  });

  test("works out the interval on each run when given a function", async () => {
    const interval = vi.fn().mockReturnValueOnce(1000).mockReturnValue(3000);
    const job = vi.fn(async () => {});
    scheduler.every("job", interval, job);

    await vi.advanceTimersByTimeAsync(1000);
    expect(job).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2999);
    expect(job).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(job).toHaveBeenCalledTimes(2);
  });

  test("skips runs during rollover when asked", async () => {
    const job = vi.fn(async () => {});
    scheduler.every("job", 1000, job, { skipDuringRollover: true });

    isRollover.mockReturnValueOnce(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(job).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(job).toHaveBeenCalledTimes(1);
  });

  test("ignores rollover by default", async () => {
    isRollover.mockReturnValue(true);
    const job = vi.fn(async () => {});
    scheduler.every("job", 1000, job);

    await vi.advanceTimersByTimeAsync(1000);
    expect(job).toHaveBeenCalledTimes(1);
  });

  test("alerts once per run of failures and keeps going", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("boom");
    const job = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(error);
    scheduler.every("job", 1000, job);

    await vi.advanceTimersByTimeAsync(2000);
    expect(job).toHaveBeenCalledTimes(2);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledWith(
      "Scheduled job job failed",
      undefined,
      error,
    );

    await vi.advanceTimersByTimeAsync(2000);
    expect(job).toHaveBeenCalledTimes(4);
    expect(alert).toHaveBeenCalledTimes(2);
  });

  test("keeps going when the alert itself fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    alert.mockRejectedValueOnce(new Error("Discord is down"));
    const job = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue();
    scheduler.every("job", 1000, job);

    await vi.advanceTimersByTimeAsync(2000);
    expect(job).toHaveBeenCalledTimes(2);
  });

  test("stop cancels pending runs and waits for the current one", async () => {
    let finished = false;
    const job = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      finished = true;
    });
    scheduler.every("job", 1000, job);

    await vi.advanceTimersByTimeAsync(1000);
    const stopped = scheduler.stop();
    await vi.advanceTimersByTimeAsync(500);
    await stopped;
    expect(finished).toBe(true);

    await vi.advanceTimersByTimeAsync(5000);
    expect(job).toHaveBeenCalledTimes(1);
  });
});
