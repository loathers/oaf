import { LoathingDate } from "kol.js";

import type {
  MrStoreItemEvent,
  PvpSeasonInfo,
} from "../../../server/apps/calendar/types.ts";
import { BouncingEmoji } from "./BouncingEmoji.tsx";
import CalendarNav from "./CalendarNav.tsx";
import { getDayEvents } from "./eventEmoji.ts";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const EVENT_IMAGES = new Map<number, string>([
  [LoathingDate.BLACK_SUNDAY, "/vortex.gif"],
  [LoathingDate.WHITE_WEDNESDAY, "/rift.gif"],
  [LoathingDate.COLLISION, "/comet.gif"],
]);

const STAT_CLASSES: Record<string, string> = {
  "Muscle Day": "stat-muscle",
  "Mysticality Day": "stat-myst",
  "Moxie Day": "stat-moxie",
};

type Props = {
  year: number;
  month: number;
  selectedDay: number | null;
  todayGameday: number;
  onSelectDay: (gameday: number) => void;
  onNavigate: (delta: number) => void;
  onJump: (year: number, month: number) => void;
  onJumpToToday: () => void;
  moonlightMode: boolean;
  mrStoreItemEvents: Record<number, MrStoreItemEvent[]>;
  towerOpenDays: number[];
  pvpSeasons: Record<number, PvpSeasonInfo>;
};

function getGridDates(year: number, month: number) {
  const firstOfMonth = new Date(Date.UTC(year, month, 1));
  const startOffset = firstOfMonth.getUTCDay();
  const start = new Date(Date.UTC(year, month, 1 - startOffset));

  const lastOfMonth = new Date(Date.UTC(year, month + 1, 0));
  const endOffset = 6 - lastOfMonth.getUTCDay();
  const end = new Date(Date.UTC(year, month + 1, endOffset));

  const dates: Date[] = [];
  const current = new Date(start);
  while (current <= end) {
    dates.push(new Date(current));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  // Pad to 42 cells (6 weeks) to prevent layout jumps
  while (dates.length < 42) {
    dates.push(new Date(current));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

export default function GregorianCalendar({
  year,
  month,
  selectedDay,
  todayGameday,
  onSelectDay,
  onNavigate,
  onJump,
  onJumpToToday,
  moonlightMode,
  mrStoreItemEvents,
  towerOpenDays,
  pvpSeasons,
}: Props) {
  const dates = getGridDates(year, month);

  return (
    <div>
      <CalendarNav
        mode="gregorian"
        year={year}
        month={month}
        onNavigate={onNavigate}
        onJump={onJump}
        onJumpToToday={onJumpToToday}
      />
      <div className="calendar-grid-wrapper">
        <div className="calendar-grid gregorian-grid">
          {DAY_NAMES.map((d) => (
            <div key={d} className="calendar-header">
              {d}
            </div>
          ))}
          {dates.map((date) => {
            const noon = new Date(date.getTime() + 12 * 60 * 60 * 1000);
            const gameday = LoathingDate.gameDayFromRealDate(noon);
            const preEpoch = gameday < 0;
            const ld = preEpoch ? null : new LoathingDate(gameday);
            const isCurrentMonth = date.getUTCMonth() === month;
            const isToday = !preEpoch && gameday === todayGameday;
            const isSelected = !preEpoch && gameday === selectedDay;
            const statDay = ld?.getStatDay() ?? null;
            const eventImage = preEpoch ? null : EVENT_IMAGES.get(gameday);
            const holidays =
              ld?.getHolidays().filter((h) => h !== statDay) ?? [];
            const events = getDayEvents(
              holidays,
              preEpoch ? undefined : mrStoreItemEvents[gameday],
              preEpoch ? undefined : pvpSeasons[gameday],
              !preEpoch && towerOpenDays.includes(gameday),
            );

            const classes = [
              "calendar-cell",
              (!isCurrentMonth || preEpoch) && "outside-month",
              preEpoch && "pre-epoch",
              isToday && "today",
              isSelected && "selected",
              statDay && STAT_CLASSES[statDay],
            ]
              .filter(Boolean)
              .join(" ");

            const style = {
              ...(moonlightMode && ld
                ? { "--moonlight": ld.getMoonlight() }
                : {}),
              ...(eventImage ? { backgroundImage: `url(${eventImage})` } : {}),
            };

            const contents = (
              <>
                <span className="cell-day">{date.getUTCDate()}</span>
                {preEpoch && <span className="cell-yore">Days of Yore</span>}
                {ld && (
                  <img
                    className="cell-moons"
                    src={`data:image/svg+xml,${encodeURIComponent(ld.getMoonsAsSvg())}`}
                    alt={ld.getMoonDescription()}
                  />
                )}
                {events.length > 0 && (
                  <span
                    className="cell-events"
                    title={events.map((e) => e.label).join(", ")}
                  >
                    {events.map((e) => e.emoji).join("")}
                  </span>
                )}
                {holidays.includes("April Fools Day") && <BouncingEmoji />}
              </>
            );

            // Days before the epoch are not selectable, so they stay inert
            return preEpoch ? (
              <div key={date.toISOString()} className={classes} style={style}>
                {contents}
              </div>
            ) : (
              <button
                type="button"
                key={date.toISOString()}
                className={classes}
                style={style}
                onClick={() => onSelectDay(gameday)}
              >
                {contents}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
