import { useRef, useState } from "react";
import type {
  PilotOptionsResponse,
  PilotRequest,
  PilotResponse,
} from "../../../server/apps/oaf/routes/pilot.js";
import type { Jsonify } from "../../../utils/json.js";
import { fetchJson, useApi } from "../../api.js";

type Emoji = Jsonify<PilotOptionsResponse>["emoji"][number];
type Result = Jsonify<PilotResponse>;

function describeResult(result: Result) {
  if (!result.success)
    return { style: "alert-error", text: "Something went wrong" };
  if (result.warning) return { style: "alert-warning", text: result.warning };
  return { style: "alert-success", text: "Message sent successfully" };
}

export default function Pilot() {
  const { data, error, loading } =
    useApi<PilotOptionsResponse>("/api/admin/pilot");
  const [showEmoji, setShowEmoji] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const messageInput = useRef<HTMLTextAreaElement>(null);

  function addEmoji(e: Emoji) {
    const el = messageInput.current;
    if (!el) return;
    el.value += `${el.value.endsWith(" ") ? "" : " "}<:${e.name}:${e.id}>`;
    setShowEmoji(false);
  }

  async function handleSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setSubmitting(true);
    setResult(null);

    const form = new FormData(ev.currentTarget);
    const body: PilotRequest = {
      channelId: form.get("channelId") as string,
      content: form.get("content") as string,
      reply: form.get("reply") as string,
      moderatorNotice: form.has("moderatorNotice"),
    };

    try {
      const sent = await fetchJson<PilotResponse>("/api/admin/pilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setResult(sent);
      if (sent.success && messageInput.current) {
        messageInput.current.value = "";
      }
    } catch {
      setResult({ success: false });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p>Loading...</p>;
  if (error) return <p>Couldn't load this page: {error.message}</p>;

  const { emoji } = data;
  const channels = data.channels.toSorted((a, b) =>
    a.name.localeCompare(b.name),
  );

  const alert = result && describeResult(result);

  return (
    <div className="form-stack">
      {alert && <div className={`alert ${alert.style}`}>{alert.text}</div>}
      <form className="form-stack" onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <label htmlFor="channelId">Channel</label>
          <select name="channelId" id="channelId">
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="reply">Reply to (optional)</label>
          <input
            name="reply"
            id="reply"
            placeholder="Paste a message link here if you want the bot to send a reply. Ignores any specified channel."
          />
        </div>
        <div>
          <label htmlFor="content">Message</label>
          <div className="message-row">
            <textarea name="content" id="content" ref={messageInput} required />
            <div className="emoji-picker">
              <button
                className="emoji-btn"
                type="button"
                title="Emoji Picker"
                onClick={() => setShowEmoji(!showEmoji)}
              >
                🙂
              </button>
              {showEmoji && (
                <div className="emoji-grid">
                  {emoji.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => addEmoji(e)}
                    >
                      <img
                        width="30"
                        alt={e.name ?? ""}
                        title={e.name ?? ""}
                        src={e.url}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="checkbox-row">
          <input type="checkbox" name="moderatorNotice" id="moderatorNotice" />
          <label htmlFor="moderatorNotice">Moderator Notice</label>
        </div>
        <button type="submit" disabled={submitting}>
          {submitting ? "Sending..." : "Send"}
        </button>
      </form>
    </div>
  );
}
