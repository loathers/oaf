import type { TagsResponse } from "../../../server/apps/oaf/routes/tags.js";
import { useApi } from "../../api.js";
import { DynamicDiscordMessage } from "../components/DiscordMessage.js";
import { DiscordUser } from "../components/DiscordUser.js";

export default function Tags() {
  const { data, error, loading } = useApi<TagsResponse>("/api/admin/tags");
  if (loading) return <p>Loading...</p>;
  if (error) return <p>Couldn't load this page: {error.message}</p>;

  return (
    <table>
      <thead>
        <tr>
          <th>Tag</th>
          <th>Content</th>
          <th>At</th>
          <th>By</th>
        </tr>
      </thead>
      <tbody>
        {data.tags.map((t) => (
          <tr key={t.tag}>
            <td>
              <code>{t.tag}</code>
            </td>
            <td>
              <DynamicDiscordMessage
                guildId={t.guildId}
                channelId={t.channelId}
                messageId={t.messageId}
              />
            </td>
            <td>{new Date(t.createdAt).toLocaleString()}</td>
            <td>
              <DiscordUser id={t.createdBy} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
