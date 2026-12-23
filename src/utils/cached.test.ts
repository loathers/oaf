import { afterEach, describe, expect, test, vi } from "vitest";

import { cached } from "./cached.js";

describe("cached", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("Computes each argument list once", () => {
    const double = vi.fn((x: number) => x * 2);
    const cachedDouble = cached(double);

    expect(cachedDouble(3)).toBe(6);
    expect(cachedDouble(3)).toBe(6);
    expect(cachedDouble(5)).toBe(10);
    expect(double).toHaveBeenCalledTimes(2);
  });

  test("Recomputes once the ttl has passed", () => {
    vi.useFakeTimers();
    const fn = vi.fn(() => "value");
    const cachedFn = cached(fn, { ttl: 1000 });

    cachedFn();
    vi.advanceTimersByTime(999);
    cachedFn();
    expect(fn).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    cachedFn();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test("Retries after a rejected promise", async () => {
    const fn = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("network error"))
      .mockResolvedValueOnce("value");
    const cachedFn = cached(fn);

    await expect(cachedFn()).rejects.toThrow("network error");
    await expect(cachedFn()).resolves.toBe("value");
    await expect(cachedFn()).resolves.toBe("value");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  test("Shares one pending promise between concurrent callers", async () => {
    const fn = vi.fn(async () => "value");
    const cachedFn = cached(fn);

    await Promise.all([cachedFn(), cachedFn()]);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
