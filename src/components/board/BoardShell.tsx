import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Viewer } from "../../ideas/auth.functions";
import { siteName } from "../../site";

/** The frame around every ideas-board page: a slim header, the page, a one-line footer. */
export function BoardShell({ viewer, children }: { viewer: Viewer | null; children: ReactNode }) {
  return (
    <div className="board">
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header className="board-bar">
        <a href="/" className="board-logo" aria-label={`${siteName} home`}>
          <img className="board-logo-wide" src="/brand/logo/lockup.svg" alt="" width="640" height="120" />
          <img className="board-logo-narrow" src="/brand/logo/badge.svg" alt="" width="40" height="40" />
        </a>
        <nav className="board-nav" aria-label="Ideas board">
          <Link to="/ideas" activeProps={{ "aria-current": "page" }} activeOptions={{ exact: true, includeSearch: false }}>
            Ideas
          </Link>
          {viewer?.isAdmin && (
            <Link to="/admin" activeProps={{ "aria-current": "page" }}>
              Admin
            </Link>
          )}
          {viewer ? (
            <Link to="/account" activeProps={{ "aria-current": "page" }}>
              Account
            </Link>
          ) : (
            <Link to="/signin" activeProps={{ "aria-current": "page" }}>
              Sign in
            </Link>
          )}
        </nav>
      </header>
      <main id="main" className="board-main">
        {children}
      </main>
      <footer className="board-foot">
        <a href="/">{siteName}</a>
        <span>Your email is never shown on this board.</span>
      </footer>
    </div>
  );
}
