type Entry<R> = { value: R; expires: number };

/**
 * Wraps fn so each distinct argument list is computed once, or once per ttl
 * milliseconds. A rejected promise is dropped, so the next call retries rather
 * than replaying the failure.
 */
export function cached<Args extends unknown[], R>(
  fn: (...args: Args) => R,
  { ttl = Number.POSITIVE_INFINITY }: { ttl?: number } = {},
): (...args: Args) => R {
  const entries = new Map<string, Entry<R>>();

  const forgetIfRejected = async (key: string, entry: Entry<R>) => {
    try {
      await entry.value;
    } catch {
      if (entries.get(key) === entry) entries.delete(key);
    }
  };

  return (...args: Args) => {
    const key = JSON.stringify(args);
    const hit = entries.get(key);
    if (hit && hit.expires > Date.now()) return hit.value;

    const entry = { value: fn(...args), expires: Date.now() + ttl };
    entries.set(key, entry);
    if (entry.value instanceof Promise) void forgetIfRejected(key, entry);
    return entry.value;
  };
}
