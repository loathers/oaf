import { useMemo } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
  XAxis,
  YAxis,
} from "recharts";

import { formatTime, type Range } from "../../../server/apps/tulips/types.ts";

const numberFormat = new Intl.NumberFormat();

function insertGapMarkers(history: HistoryEntry[]) {
  if (history.length < 2) return history;

  const intervals = history
    .slice(1)
    .map((h, i) => h.timestamp - history[i].timestamp);
  const sorted = [...intervals].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const threshold = median * 3;

  const result: Record<string, unknown>[] = [];
  for (let i = 0; i < history.length; i++) {
    if (i > 0 && history[i].timestamp - history[i - 1].timestamp > threshold) {
      result.push({ timestamp: history[i].timestamp - 1 });
    }
    result.push(history[i]);
  }
  return result;
}

type RawEntry = { time: string; timestamp: number; value: number };
type OHLCEntry = RawEntry & {
  open: number;
  high: number;
  low: number;
  range: [number, number];
};
type HistoryEntry = RawEntry | OHLCEntry;

function isOHLCEntry(e: HistoryEntry): e is OHLCEntry {
  return "open" in e;
}

function getDirection(change: number | null) {
  if (change === null || change === 0) return "flat";
  return change > 0 ? "up" : "down";
}

const changeFormat = new Intl.NumberFormat(undefined, {
  signDisplay: "exceptZero",
});
const percentFormat = new Intl.NumberFormat(undefined, {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

// Intl emits a hyphen-minus; a true minus matches the width of the plus
function withMinus(s: string) {
  return s.replace("-", "\u2212");
}

function tooltipDateOptions(range: Range): Intl.DateTimeFormatOptions {
  const date = { month: "short", day: "numeric", year: "numeric" } as const;
  switch (range) {
    case "1D":
    case "1W":
      return { ...date, hour: "numeric", minute: "2-digit" };
    case "1M":
    case "YTD":
      return { ...date, hour: "numeric" };
    default:
      return date;
  }
}

const AXIS_TICK = { fill: "var(--muted)", fontSize: 12 };

export default function TulipCard({
  name,
  color,
  current,
  first,
  history,
  range,
}: {
  name: string;
  color: string;
  current: number;
  first: number | null;
  history: HistoryEntry[];
  range: Range;
}) {
  const bucketed = history.some(isOHLCEntry);
  const chartData = useMemo(() => insertGapMarkers(history), [history]);
  const [high, low] = history.reduce<[number | null, number | null]>(
    ([hi, lo], entry) => {
      const pointHigh = isOHLCEntry(entry) ? entry.high : entry.value;
      const pointLow = isOHLCEntry(entry) ? entry.low : entry.value;
      return [
        hi === null || pointHigh > hi ? pointHigh : hi,
        lo === null || pointLow < lo ? pointLow : lo,
      ];
    },
    [null, null],
  );
  const change = first !== null ? current - first : null;
  const ratio = change !== null && first ? change / first : null;
  const direction = getDirection(change);

  return (
    <section className="tulip-card">
      <h2 className="tulip-name">{name}</h2>
      <div className="tulip-price">
        {numberFormat.format(current)}
        <span className="tulip-unit">Chroner</span>
      </div>
      <div className="tulip-meta">
        {change !== null && (
          <span className={`tulip-change ${direction}`}>
            {withMinus(changeFormat.format(change))}
            {ratio !== null && ` (${withMinus(percentFormat.format(ratio))})`}
          </span>
        )}
        {high !== null && low !== null && (
          <span className="tulip-range">
            L {numberFormat.format(low)} / H {numberFormat.format(high)}
          </span>
        )}
      </div>
      <div className="tulip-chart">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 5, right: 0, bottom: 0, left: 0 }}
          >
            <XAxis
              dataKey="timestamp"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: "var(--rule)" }}
              minTickGap={40}
              tickFormatter={(v: number) =>
                formatTime(new Date(v).toISOString(), range)
              }
            />
            <YAxis
              domain={[
                (min: number) => {
                  const m = low !== null && low < min ? low : min;
                  return Math.floor(m - (m * 0.05 || 1));
                },
                (max: number) => {
                  const m = high !== null && high > max ? high : max;
                  return Math.ceil(m + (m * 0.05 || 1));
                },
              ]}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={45}
              tickFormatter={(v: number) => numberFormat.format(v)}
            />
            <Tooltip
              content={({ active, payload }: TooltipContentProps) => {
                if (!active || !payload?.length) return null;
                const entry = payload[0].payload as HistoryEntry;
                return (
                  <div className="tulip-tooltip">
                    <p className="tulip-tooltip-label">
                      {new Date(entry.time).toLocaleDateString(
                        undefined,
                        tooltipDateOptions(range),
                      )}
                    </p>
                    {isOHLCEntry(entry) ? (
                      <p className="tulip-tooltip-value" style={{ color }}>
                        O {numberFormat.format(entry.open)} H{" "}
                        {numberFormat.format(entry.high)} L{" "}
                        {numberFormat.format(entry.low)} C{" "}
                        {numberFormat.format(entry.value)} Chroner
                      </p>
                    ) : (
                      <p className="tulip-tooltip-value" style={{ color }}>
                        {numberFormat.format(entry.value)} Chroner
                      </p>
                    )}
                  </div>
                );
              }}
            />
            {bucketed && (
              <Area
                type="stepAfter"
                dataKey="range"
                stroke={color}
                strokeOpacity={0.4}
                strokeWidth={1}
                fill={color}
                fillOpacity={0.15}
                dot={false}
                isAnimationActive={false}
                tooltipType="none"
              />
            )}
            <Area
              type="stepAfter"
              dataKey="value"
              stroke={color}
              strokeWidth={1.5}
              fill="none"
              dot={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
