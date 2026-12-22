import { createBrowserRouter, Navigate } from "react-router";

import RouteError from "./components/RouteError.js";
import AdminLayout, { loader as adminLoader } from "./pages/AdminLayout.js";
import Dailies, {
  action as dailiesAction,
  loader as dailiesLoader,
} from "./pages/Dailies.js";
import Offers, { loader as offersLoader } from "./pages/Offers.js";
import Pilot, {
  action as pilotAction,
  loader as pilotLoader,
} from "./pages/Pilot.js";
import Raffle, { loader as raffleLoader } from "./pages/Raffle.js";
import Tags, { loader as tagsLoader } from "./pages/Tags.js";
import Verified, { loader as verifiedLoader } from "./pages/Verified.js";

export const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/admin" replace /> },
  {
    path: "/admin",
    loader: adminLoader,
    Component: AdminLayout,
    errorElement: <RouteError />,
    hydrateFallbackElement: <div className="container">Loading...</div>,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Navigate to="offers" replace /> },
          {
            path: "dailies",
            loader: dailiesLoader,
            action: dailiesAction,
            Component: Dailies,
          },
          { path: "offers", loader: offersLoader, Component: Offers },
          {
            path: "pilot",
            loader: pilotLoader,
            action: pilotAction,
            Component: Pilot,
          },
          { path: "tags", loader: tagsLoader, Component: Tags },
          { path: "verified", loader: verifiedLoader, Component: Verified },
          { path: "raffle", loader: raffleLoader, Component: Raffle },
        ],
      },
    ],
  },
]);
