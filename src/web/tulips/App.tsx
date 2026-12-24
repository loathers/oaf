import { useCallback, useEffect, useState } from "react";

import type { PricesResponse } from "../../server/apps/tulips/routes/prices.ts";
import { RANGES, type Range } from "../../server/apps/tulips/types.ts";
import type { Jsonify } from "../../utils/json.ts";
import { fetchJson } from "../api.ts";
import ThemeToggle from "./components/ThemeToggle.tsx";
import TulipCard from "./components/TulipCard.tsx";

type PriceEntry = Jsonify<PricesResponse>["prices"][number];
type ColorValue = PriceEntry["red"];
type OHLC = Exclude<ColorValue, number>;

function isOHLC(v: ColorValue): v is OHLC {
  return typeof v === "object";
}

function toClose(v: ColorValue): number;
function toClose(v: ColorValue | null): number | null;
function toClose(v: ColorValue | null): number | null {
  if (v === null) return null;
  return isOHLC(v) ? v.close : v;
}

const RANGE_KEYS = Object.keys(RANGES) as Range[];

const tulips = [
  { name: "Red Tulips", color: "var(--tulip-red)", key: "red" as const },
  { name: "White Tulips", color: "var(--tulip-white)", key: "white" as const },
  { name: "Blue Tulips", color: "var(--tulip-blue)", key: "blue" as const },
];

export default function App() {
  const [prices, setPrices] = useState<PriceEntry[]>([]);
  const [range, setRange] = useState<Range>("1M");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPrices = useCallback(async () => {
    try {
      const data = await fetchJson<PricesResponse>(
        `/api/prices?range=${range}`,
      );
      setPrices(data.prices);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch prices");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void fetchPrices();
    const id = setInterval(() => void fetchPrices(), 60_000);
    return () => clearInterval(id);
  }, [fetchPrices]);

  // Data comes back oldest-first from API
  const current = prices.at(-1) ?? null;
  const first = prices[0] ?? null;

  return (
    <div className="container">
      <header className="masthead">
        <h1>Floral Mercantile Exchange</h1>
        <div className="range-bar">
          {RANGE_KEYS.map((r) => (
            <button
              type="button"
              key={r}
              className={`toggle-btn ${r === range ? "active" : ""}`}
              aria-pressed={r === range}
              onClick={() => setRange(r)}
            >
              {r}
            </button>
          ))}
        </div>
      </header>
      {error && (
        <div className="error-state">
          Couldn’t load prices ({error}). Retrying every minute.
        </div>
      )}
      {range === "10Y" && (
        <p className="data-note">
          Live collection started Aug 2025. Earlier data imported from previous
          tools and may contain gaps.
        </p>
      )}
      {loading && <div className="loading-state">Loading...</div>}
      {!loading && prices.length > 0 && (
        <main>
          {tulips.map((t) => (
            <TulipCard
              key={t.key}
              name={t.name}
              color={t.color}
              current={toClose(current?.[t.key] ?? 0)}
              first={toClose(first?.[t.key] ?? null)}
              range={range}
              history={prices.map((p) => {
                const v = p[t.key];
                const ts = new Date(p.createdAt).getTime();
                if (!isOHLC(v)) {
                  return { time: p.createdAt, timestamp: ts, value: v };
                }
                return {
                  time: p.createdAt,
                  timestamp: ts,
                  value: v.close,
                  open: v.open,
                  high: v.high,
                  low: v.low,
                  range: [v.low, v.high] satisfies [number, number],
                };
              })}
            />
          ))}
        </main>
      )}
      <ThemeToggle />
    </div>
  );
}
