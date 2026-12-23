import { useEffect, useRef, useState } from "react";
import {
  type ActionFunctionArgs,
  Form,
  type LoaderFunctionArgs,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";

import type {
  PilotOptionsResponse,
  PilotRequest,
  PilotResponse,
} from "../../../server/apps/oaf/routes/pilot.ts";
import type { Jsonify } from "../../../utils/json.ts";
import { fetchJson } from "../../api.ts";

type Emoji = Jsonify<PilotOptionsResponse>["emoji"][number];
type Result = Jsonify<PilotResponse>;

function describeResult(result: Result) {
  if (!result.success)
    return { style: "alert-error", text: "Something went wrong" };
  if (result.warning) return { style: "alert-warning", text: result.warning };
  return { style: "alert-success", text: "Message sent successfully" };
}

export async function loader({ request }: LoaderFunctionArgs) {
  return await fetchJson<PilotOptionsResponse>("/api/admin/pilot", {
    signal: request.signal,
  });
}

export async function action({ request }: ActionFunctionArgs): Promise<Result> {
  const form = await request.formData();
  const body: PilotRequest = {
    channelId: String(form.get("channelId") ?? ""),
    content: String(form.get("content") ?? ""),
    reply: String(form.get("reply") ?? ""),
    moderatorNotice: form.has("moderatorNotice"),
  };

  try {
    return await fetchJson<PilotResponse>("/api/admin/pilot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { success: false };
  }
}

export default function Pilot() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const submitting = useNavigation().state === "submitting";
  const [showEmoji, setShowEmoji] = useState(false);
  const messageInput = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (result?.success && messageInput.current) {
      messageInput.current.value = "";
    }
  }, [result]);

  function addEmoji(e: Emoji) {
    const el = messageInput.current;
    if (!el) return;
    el.value += `${el.value.endsWith(" ") ? "" : " "}<:${e.name}:${e.id}>`;
    setShowEmoji(false);
  }

  const { emoji } = data;
  const channels = data.channels.toSorted((a, b) =>
    a.name.localeCompare(b.name),
  );

  const alert = result && describeResult(result);

  return (
    <div className="form-stack">
      {alert && <div className={`alert ${alert.style}`}>{alert.text}</div>}
      <Form method="post" className="form-stack">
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
      </Form>
    </div>
  );
}
