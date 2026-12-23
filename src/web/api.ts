import { useEffect, useState } from "react";

import type { Jsonify } from "../utils/json.ts";

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function describeFailure(response: Response) {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === "string") return body.error;
  } catch {
    // Not a JSON error body; fall back to the status
  }
  return `${response.status} ${response.statusText}`;
}

export async function fetchJson<T>(
  url: string,
  init?: RequestInit,
): Promise<Jsonify<T>> {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw new HttpError(response.status, await describeFailure(response));
  }
  return (await response.json()) as Jsonify<T>;
}

type ApiState<T> =
  | { data: null; error: null; loading: true }
  | { data: Jsonify<T>; error: null; loading: false }
  | { data: null; error: Error; loading: false };

/** For components that fetch their own data; pages use route loaders. */
export function useApi<T>(url: string | null): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({
    data: null,
    error: null,
    loading: true,
  });

  useEffect(() => {
    if (url === null) return;
    let cancelled = false;
    setState({ data: null, error: null, loading: true });
    void (async () => {
      try {
        const data = await fetchJson<T>(url);
        if (!cancelled) setState({ data, error: null, loading: false });
      } catch (e) {
        const error = e instanceof Error ? e : new Error(String(e));
        if (!cancelled) setState({ data: null, error, loading: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  return state;
}
