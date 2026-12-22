import {
  Link,
  type LoaderFunctionArgs,
  Outlet,
  useLoaderData,
  useLocation,
  useNavigation,
} from "react-router";

import type { MeResponse } from "../../../server/apps/oaf/routes/auth.js";
import { fetchJson, HttpError } from "../../api.js";

export async function loader({ request }: LoaderFunctionArgs) {
  try {
    return await fetchJson<MeResponse>("/api/auth/me", {
      signal: request.signal,
    });
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      return { user: null };
    }
    throw error;
  }
}

export default function AdminLayout() {
  const { user } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const location = useLocation();

  if (!user)
    return (
      <div className="container">
        <p>You are not logged in. Please use the login link from Discord.</p>
      </div>
    );

  // Only a move to another page replaces the content; reloads after a form
  // or a search param change are left to the page
  const changingPage =
    navigation.state === "loading" &&
    navigation.location.pathname !== location.pathname;

  return (
    <div className="container">
      <div className="admin-header">
        <h1>O.A.F. Admin Panel</h1>
        <div className="user-menu">
          <span>{user.name}</span>
          <img
            className="avatar"
            src={user.avatar}
            alt={user.name}
            title={user.name}
          />
          <nav className="nav-links">
            <Link to="/admin/dailies">Dailies</Link>
            <Link to="/admin/offers">Offers</Link>
            <Link to="/admin/pilot">Pilot</Link>
            <Link to="/admin/tags">Tags</Link>
            <Link to="/admin/verified">Verified</Link>
            <Link to="/admin/raffle">Raffle</Link>
            <a href="/logout">Logout</a>
          </nav>
        </div>
      </div>
      <hr />
      {changingPage ? <p>Loading...</p> : <Outlet />}
    </div>
  );
}
