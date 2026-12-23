import { type LoaderFunctionArgs, useLoaderData } from "react-router";
import type { OffersResponse } from "../../../server/apps/oaf/routes/offers.ts";
import { fetchJson } from "../../api.ts";

export async function loader({ request }: LoaderFunctionArgs) {
  return await fetchJson<OffersResponse>("/api/admin/offers", {
    signal: request.signal,
  });
}

export default function Offers() {
  const data = useLoaderData<typeof loader>();

  return (
    <table>
      <thead>
        <tr>
          <th>Buyer</th>
          <th>Item</th>
          <th className="numeric">Price</th>
        </tr>
      </thead>
      <tbody>
        {data.offers.map((o) => (
          <tr key={`${o.buyer.playerId}-${o.itemId}`}>
            <td>
              {o.buyer.playerName} (#{o.buyer.playerId})
            </td>
            <td title={o.itemId.toString()}>{o.itemName}</td>
            <td className="numeric">{o.price.toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
