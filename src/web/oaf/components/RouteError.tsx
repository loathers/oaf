import { isRouteErrorResponse, useRouteError } from "react-router";

function describe(error: unknown) {
  if (isRouteErrorResponse(error)) return `${error.status} ${error.statusText}`;
  if (error instanceof Error) return error.message;
  return String(error);
}

export default function RouteError() {
  return <p>Couldn't load this page: {describe(useRouteError())}</p>;
}
