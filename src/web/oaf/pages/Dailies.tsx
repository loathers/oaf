import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  useLoaderData,
  useLocation,
  useNavigation,
  useSearchParams,
} from "react-router";

import type {
  DailiesResponse,
  DailySubmissionsResponse,
  IgnoreResponse,
} from "../../../server/apps/oaf/routes/dailies.ts";
import type { Jsonify } from "../../../utils/json.ts";
import { fetchJson } from "../../api.ts";
import IgnoreButton from "../components/IgnoreButton.tsx";

type Daily = Jsonify<DailiesResponse>["dailies"][number];

export async function loader({ request }: LoaderFunctionArgs) {
  const selectedKey = new URL(request.url).searchParams.get("key");
  const init = { signal: request.signal };
  const [{ dailies }, detail] = await Promise.all([
    fetchJson<DailiesResponse>("/api/admin/dailies", init),
    selectedKey
      ? fetchJson<DailySubmissionsResponse>(
          `/api/admin/dailies/${encodeURIComponent(selectedKey)}`,
          init,
        )
      : null,
  ]);
  return { dailies, selectedKey, submissions: detail?.submissions ?? [] };
}

export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const playerId = String(form.get("playerId"));
  return await fetchJson<IgnoreResponse>(
    `/api/admin/dailies/ignore/${encodeURIComponent(playerId)}`,
    { method: request.method },
  );
}

function rowBackground(entry: Daily) {
  if (entry.thresholdReached === true) return "#c6f6d5";
  if (entry.thresholdReached === false) return "#fefcbf";
  if (entry.submissionCount > 0) return "#fed7d7";
  return undefined;
}

export default function Dailies() {
  const { dailies, selectedKey, submissions } = useLoaderData<typeof loader>();
  const [, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  const location = useLocation();
  const detailLoading =
    navigation.state === "loading" &&
    navigation.location.pathname === location.pathname &&
    navigation.location.search !== location.search;

  const toggle = (key: string) =>
    setSearchParams(selectedKey === key ? {} : { key });

  const consensusValue = dailies.find((d) => d.key === selectedKey)?.value;

  const grouped = Map.groupBy(submissions, (s) => s.value);

  return (
    <div>
      <h2>Dailies</h2>
      <table>
        <thead>
          <tr>
            <th>Key</th>
            <th>Value</th>
          </tr>
        </thead>
        <tbody>
          {[...dailies]
            .sort((a, b) => {
              if (a.crowdsourced !== b.crowdsourced)
                return a.crowdsourced ? -1 : 1;
              const aReached = a.thresholdReached === true;
              const bReached = b.thresholdReached === true;
              if (aReached !== bReached) return aReached ? -1 : 1;
              return 0;
            })
            .map((entry) => {
              if (!entry.crowdsourced) {
                return (
                  <tr
                    key={entry.key}
                    style={{ background: entry.value ? "#c6f6d5" : undefined }}
                  >
                    <td>
                      <strong>{entry.displayName}</strong>
                    </td>
                    <td>
                      {entry.value ? (
                        <code>{entry.value}</code>
                      ) : (
                        <em>Pending</em>
                      )}
                    </td>
                  </tr>
                );
              }

              return (
                <tr
                  key={entry.key}
                  onClick={() => toggle(entry.key)}
                  style={{
                    cursor: "pointer",
                    background: rowBackground(entry),
                  }}
                >
                  <td>
                    <strong>{entry.displayName}</strong>
                  </td>
                  <td>
                    {entry.value ? (
                      <code>{entry.value}</code>
                    ) : entry.submissionCount > 0 ? (
                      <em>
                        Dissent ({entry.submissionCount} submission
                        {entry.submissionCount !== 1 ? "s" : ""})
                      </em>
                    ) : (
                      <em>No submissions</em>
                    )}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>

      {selectedKey && (
        <div style={{ marginTop: "1.5rem" }}>
          <h3>
            Submissions for <code>{selectedKey}</code>
          </h3>
          {detailLoading ? (
            <p>Loading...</p>
          ) : submissions.length === 0 ? (
            <p>No submissions yet.</p>
          ) : (
            [...grouped]
              .sort(([, a], [, b]) => b.length - a.length)
              .map(([value, subs]) => (
                <div key={value} style={{ marginTop: "1rem" }}>
                  <h4>
                    <code>{value}</code>{" "}
                    <span style={{ color: "#718096", fontWeight: "normal" }}>
                      ({subs.length} vote{subs.length !== 1 ? "s" : ""})
                    </span>
                  </h4>
                  <table>
                    <thead>
                      <tr>
                        <th>Player</th>
                        <th>Submitted At</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {subs.map((s) => (
                        <tr
                          key={s.playerId}
                          style={
                            s.crowdsourcingIgnored
                              ? { opacity: 0.4 }
                              : undefined
                          }
                        >
                          <td>
                            {s.playerName} (#{s.playerId})
                          </td>
                          <td>
                            {new Date(s.submittedAt).toLocaleTimeString()}
                          </td>
                          <td>
                            {(s.crowdsourcingIgnored ||
                              (consensusValue && value !== consensusValue)) && (
                              <IgnoreButton
                                playerId={s.playerId}
                                ignored={s.crowdsourcingIgnored}
                              />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))
          )}
        </div>
      )}
    </div>
  );
}
