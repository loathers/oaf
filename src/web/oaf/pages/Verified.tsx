import type { VerifiedResponse } from "../../../server/apps/oaf/routes/verified.js";
import { useApi } from "../../api.js";
import { DiscordUser } from "../components/DiscordUser.js";

export default function Verified() {
  const { data, error, loading } = useApi<VerifiedResponse>(
    "/api/admin/verified",
  );
  if (loading) return <p>Loading...</p>;
  if (error) return <p>Couldn't load this page: {error.message}</p>;

  return (
    <table>
      <thead>
        <tr>
          <th>Player</th>
          <th>Discord User</th>
        </tr>
      </thead>
      <tbody>
        {data.players.map((p) => (
          <tr key={p.playerId}>
            <td>
              {p.playerName} (#{p.playerId})
            </td>
            <td>{p.discordId && <DiscordUser id={p.discordId} />}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
