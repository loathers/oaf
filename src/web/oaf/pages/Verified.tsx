import { type LoaderFunctionArgs, useLoaderData } from "react-router";
import type { VerifiedResponse } from "../../../server/apps/oaf/routes/verified.ts";
import { fetchJson } from "../../api.ts";
import { DiscordUser } from "../components/DiscordUser.tsx";

export async function loader({ request }: LoaderFunctionArgs) {
  return await fetchJson<VerifiedResponse>("/api/admin/verified", {
    signal: request.signal,
  });
}

export default function Verified() {
  const data = useLoaderData<typeof loader>();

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
