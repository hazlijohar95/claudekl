import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({ routeTree, scrollRestoration: true, defaultErrorComponent: LoadError });
}

/** A page's data failed to load, most often a dropped connection. */
function LoadError() {
  return (
    <div className="load-error">
      <h1>That didn't load.</h1>
      <p>Check your connection and try again.</p>
      <a className="btn btn-ink" href="">
        Reload
      </a>
    </div>
  );
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
