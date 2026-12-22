import type { RaffleResponse } from "../../../server/apps/oaf/routes/raffle.js";
import type { Jsonify } from "../../../utils/json.js";
import { useApi } from "../../api.js";

type Winner = Jsonify<RaffleResponse>["raffles"][number]["winners"][number];

function formatWinners(winners: Winner[]) {
  return winners.map((w) => (
    <div key={w.player.playerId}>
      {w.player.playerName} (#{w.player.playerId})
      {w.player.discordId && " (verified)"}, {w.tickets} tickets
    </div>
  ));
}

export default function Raffle() {
  const { data, error, loading } = useApi<RaffleResponse>("/api/admin/raffle");
  if (loading) return <p>Loading...</p>;
  if (error) return <p>Couldn't load this page: {error.message}</p>;

  return (
    <table>
      <thead>
        <tr>
          <th>Gameday</th>
          <th>First Prize</th>
          <th>Winner</th>
          <th>Second Prize</th>
          <th>Winners</th>
        </tr>
      </thead>
      <tbody>
        {data.raffles.map((r) => (
          <tr key={r.gameday}>
            <td>{r.gameday}</td>
            <td>{r.firstPrize}</td>
            <td>{formatWinners(r.winners.filter((w) => w.place === 1))}</td>
            <td>{r.secondPrize}</td>
            <td>{formatWinners(r.winners.filter((w) => w.place === 2))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
