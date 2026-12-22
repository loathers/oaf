import { type LoaderFunctionArgs, useLoaderData } from "react-router";
import type { RaffleResponse } from "../../../server/apps/oaf/routes/raffle.js";
import type { Jsonify } from "../../../utils/json.js";
import { fetchJson } from "../../api.js";

type Winner = Jsonify<RaffleResponse>["raffles"][number]["winners"][number];

function formatWinners(winners: Winner[]) {
  return winners.map((w) => (
    <div key={w.playerId}>
      {w.playerName} (#{w.playerId}){w.discordId && " (verified)"}, {w.tickets}{" "}
      tickets
    </div>
  ));
}

export async function loader({ request }: LoaderFunctionArgs) {
  return await fetchJson<RaffleResponse>("/api/admin/raffle", {
    signal: request.signal,
  });
}

export default function Raffle() {
  const data = useLoaderData<typeof loader>();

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
