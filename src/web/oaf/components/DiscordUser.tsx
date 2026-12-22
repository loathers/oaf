import type { UserResponse } from "../../../server/apps/oaf/routes/user.js";
import { useApi } from "../../api.js";

type Props = {
  id: string;
};

export function DiscordUser({ id }: Props) {
  const { data } = useApi<UserResponse>(`/api/resources/user?id=${id}`);
  return <span>{data?.user?.name ?? id}</span>;
}
