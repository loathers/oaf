import type { OffersResponse } from "../../../server/apps/oaf/routes/offers.js";
import { useApi } from "../../api.js";

export default function Offers() {
  const { data, error, loading } = useApi<OffersResponse>("/api/admin/offers");
  if (loading) return <p>Loading...</p>;
  if (error) return <p>Couldn't load this page: {error.message}</p>;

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
