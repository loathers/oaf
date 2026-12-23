import { type LoaderFunctionArgs, useLoaderData } from "react-router";
import type { TagsResponse } from "../../../server/apps/oaf/routes/tags.ts";
import { fetchJson } from "../../api.ts";
import { DynamicDiscordMessage } from "../components/DiscordMessage.tsx";
import { DiscordUser } from "../components/DiscordUser.tsx";

export async function loader({ request }: LoaderFunctionArgs) {
  return await fetchJson<TagsResponse>("/api/admin/tags", {
    signal: request.signal,
  });
}

export default function Tags() {
  const data = useLoaderData<typeof loader>();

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
