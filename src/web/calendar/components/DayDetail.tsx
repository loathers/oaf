import type { CalendarData } from "../../../server/apps/calendar/types.ts";
import DailiesSection from "./DailiesSection.tsx";
import DateSection from "./DateSection.tsx";
import HolidaysSection from "./HolidaysSection.tsx";
import MoonsSection from "./MoonsSection.tsx";
import MrStoreSection from "./MrStoreSection.tsx";
import PvpSeasonSection from "./PvpSeasonSection.tsx";
import RaffleSection from "./RaffleSection.tsx";
import TowerSection from "./TowerSection.tsx";
import WardrobeSection from "./WardrobeSection.tsx";
import YamBatterySection from "./YamBatterySection.tsx";

type Props = {
  gameday: number;
  todayGameday: number;
  data: CalendarData;
  loading?: boolean;
  visible?: boolean;
  onNavigateToDay?: () => void;
};

export default function DayDetail({
  gameday,
  todayGameday,
  data,
  loading,
  visible = true,
  onNavigateToDay,
}: Props) {
  const isFuture = gameday > todayGameday;

  return (
    <div className={`day-detail${loading ? " day-detail-loading" : ""}`}>
      {!visible && onNavigateToDay && (
        <button
          type="button"
          className="day-detail-goto"
          onClick={onNavigateToDay}
        >
          Show in calendar
        </button>
      )}
      <DateSection gameday={gameday} />
      <MoonsSection gameday={gameday} />
      <HolidaysSection gameday={gameday} />
      <TowerSection gameday={gameday} towerOpenDays={data.towerOpenDays} />
      <MrStoreSection events={data.mrStoreItemEvents[gameday]} />
      <PvpSeasonSection gameday={gameday} pvpSeasons={data.pvpSeasons} />
      <DailiesSection
        gameday={gameday}
        todayGameday={todayGameday}
        dailies={isFuture ? undefined : data.dailies[gameday]}
      />
      <RaffleSection
        gameday={gameday}
        todayGameday={todayGameday}
        raffle={isFuture ? undefined : data.raffles[gameday]}
      />
      <YamBatterySection effects={data.yamBattery[gameday]} />
      <WardrobeSection gameday={gameday} />
    </div>
  );
}
