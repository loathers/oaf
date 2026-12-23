import { LoathingDate } from "kol.js";
import React from "react";

import type {
  MrStoreItemEvent,
  PvpSeasonInfo,
} from "../../../server/apps/calendar/types.ts";
import { BouncingEmoji } from "./BouncingEmoji.tsx";
import CalendarNav from "./CalendarNav.tsx";
import { getDayEvents } from "./eventEmoji.ts";

const KOL_MONTH_DAYS = [1, 2, 3, 4, 5, 6, 7, 8];

const MONTH_NAMES = [
  "Jarlsuary",
  "Frankuary",
  "Starch",
  "April",
  "Martinus",
  "Bill",
  "Bor",
  "Petember",
  "Carlvember",
  "Porktober",
  "Boozember",
  "Dougtember",
];

const STAT_CLASSES: Record<string, string> = {
  "Muscle Day": "stat-muscle",
  "Mysticality Day": "stat-myst",
  "Moxie Day": "stat-moxie",
};

type Props = {
  kolYear: number;
  selectedDay: number | null;
  todayGameday: number;
  onSelectDay: (gameday: number) => void;
  onNavigate: (delta: number) => void;
  onJump: (kolYear: number) => void;
  onJumpToToday: () => void;
  moonlightMode: boolean;
  mrStoreItemEvents: Record<number, MrStoreItemEvent[]>;
  towerOpenDays: number[];
  pvpSeasons: Record<number, PvpSeasonInfo>;
};

export default function KolCalendar({
  kolYear,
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
  return (
    <div>
      <CalendarNav
        mode="kol"
        kolYear={kolYear}
        onNavigate={onNavigate}
        onJump={onJump}
        onJumpToToday={onJumpToToday}
      />
      <div className="calendar-grid-wrapper">
        <div className="calendar-grid kol-grid">
          <div className="calendar-header" />
          {KOL_MONTH_DAYS.map((day) => (
            <div key={day} className="calendar-header">
              {day}
            </div>
          ))}
          {MONTH_NAMES.map((monthName, monthIndex) => (
            <React.Fragment key={monthName}>
              <div className="kol-month-label">{monthName}</div>
              {Array.from({ length: 8 }, (_, dayIndex) => {
                const gameday = LoathingDate.getDaysSinceEpoch(
                  kolYear,
                  monthIndex,
                  dayIndex + 1,
                );
                const ld = new LoathingDate(gameday);
                const isToday = gameday === todayGameday;
                const isSelected = gameday === selectedDay;
                const statDay = ld.getStatDay();
                const holidays = ld.getHolidays().filter((h) => h !== statDay);
                const events = getDayEvents(
                  holidays,
                  mrStoreItemEvents[gameday],
                  pvpSeasons[gameday],
                  towerOpenDays.includes(gameday),
                );

                const classes = [
                  "calendar-cell",
                  "kol-cell",
                  isToday && "today",
                  isSelected && "selected",
                  statDay && STAT_CLASSES[statDay],
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <button
                    type="button"
                    key={gameday}
                    className={classes}
                    style={
                      moonlightMode
                        ? ({
                            "--moonlight": ld.getMoonlight(),
                          } as React.CSSProperties)
                        : undefined
                    }
                    onClick={() => onSelectDay(gameday)}
                  >
                    {isToday && <span className="today-dot" title="Today" />}
                    <img
                      className="cell-moons"
                      src={`data:image/svg+xml,${encodeURIComponent(ld.getMoonsAsSvg())}`}
                      alt={ld.getMoonDescription()}
                    />
                    {events.length > 0 && (
                      <span
                        className="cell-events"
                        title={events.map((e) => e.label).join(", ")}
                      >
                        {events.map((e) => e.emoji).join("")}
                      </span>
                    )}
                    {holidays.includes("April Fools Day") && <BouncingEmoji />}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
