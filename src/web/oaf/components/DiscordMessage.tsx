import type { MessageResponse } from "../../../server/apps/oaf/routes/message.js";
import type { Jsonify } from "../../../utils/json.js";
import { useApi } from "../../api.js";

const formatDate = (d: Date) => {
  const days = Math.ceil(((Date.now() - d.getTime()) / 1000) * 60 * 60 * 24);
  return `${
    days === 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString()
  } ${d.toLocaleTimeString(undefined, { timeStyle: "short" })}`;
};

type MessageData = Jsonify<MessageResponse>["message"];

type Props = {
  message: MessageData;
};

export default function DiscordMessage({ message }: Props) {
  return (
    <div className="discord-message">
      {message ? (
        <img
          className="dm-avatar"
          src={message.authorAvatar}
          alt={message.authorName}
        />
      ) : (
        <div className="skeleton skeleton-circle" />
      )}
      <div className="dm-body">
        <div className="dm-header">
          {message ? (
            <span className="dm-author">{message.authorName}</span>
          ) : (
            <span className="skeleton skeleton-text" />
          )}
          {message ? (
            <span className="dm-date">
              {formatDate(new Date(message.createdAt))}
            </span>
          ) : (
            <span className="skeleton skeleton-text" style={{ width: 60 }} />
          )}
        </div>
        {message ? (
          <span className="dm-content">{message.content}</span>
        ) : (
          <span className="skeleton skeleton-text-wide" />
        )}
      </div>
    </div>
  );
}

type DynamicProps = {
  guildId: string;
  channelId: string;
  messageId: string;
};

export function DynamicDiscordMessage({
  guildId,
  channelId,
  messageId,
}: DynamicProps) {
  const { data } = useApi<MessageResponse>(
    `/api/resources/message?${new URLSearchParams({ guildId, channelId, messageId })}`,
  );
  return <DiscordMessage message={data?.message ?? null} />;
}
