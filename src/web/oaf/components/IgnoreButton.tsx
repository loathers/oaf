import { useFetcher } from "react-router";

type Props = { playerId: number; ignored: boolean };

export default function IgnoreButton({ playerId, ignored }: Props) {
  const fetcher = useFetcher();
  return (
    <fetcher.Form method={ignored ? "delete" : "post"}>
      <input type="hidden" name="playerId" value={playerId} />
      <button type="submit" disabled={fetcher.state !== "idle"}>
        {ignored ? "Unignore" : "Ignore"}
      </button>
    </fetcher.Form>
  );
}
