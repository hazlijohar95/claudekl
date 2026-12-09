import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ErrorNote } from "../../../components/board/bits";
import { useAction } from "../../../components/board/useAction";
import { confirmSignIn } from "../../../ideas/auth.functions";
import { parseNext } from "../../../ideas/domain";
import { siteName } from "../../../site";

export const Route = createFileRoute("/_board/signin/confirm")({
  validateSearch: (search): { next?: string } => ({ next: typeof search.next === "string" ? search.next : undefined }),
  head: () => ({ meta: [{ title: `Check your email · Ideas · ${siteName}` }, { name: "robots", content: "noindex" }] }),
  component: Confirm,
});

/**
 * Where the emailed link lands. Opening it does nothing by itself: mail
 * scanners open links too, and would spend it. Signing in takes the button.
 */
function Confirm() {
  const navigate = useNavigate();
  const next = parseNext(Route.useSearch().next);
  // The token is in the URL fragment, which only the browser can read.
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => setToken(window.location.hash.slice(1)), []);

  const confirm = useAction(
    (data: { token: string }) => confirmSignIn({ data }),
    ({ named }) => (named ? navigate({ href: next, replace: true }) : navigate({ to: "/welcome", search: { next }, replace: true })),
  );

  return (
    <div className="board-head board-narrow">
      <h1>
        Almost there<em>.</em>
      </h1>
      {token === "" ? (
        <p className="board-lede">This sign-in link is incomplete. Open the link from your email again, or ask for a new one.</p>
      ) : (
        <>
          <p className="board-lede">Tap the button to finish signing in.</p>
          <button type="button" className="btn btn-ink" disabled={!token || confirm.pending} onClick={() => token && void confirm.run({ token })}>
            {confirm.pending ? "Signing in…" : "Finish signing in"}
          </button>
        </>
      )}
      <ErrorNote error={confirm.error} />
      {(confirm.error || token === "") && (
        <Link to="/signin" search={{ next }} className="btn btn-sm" activeOptions={{ exact: true }}>
          Get a new link
        </Link>
      )}
    </div>
  );
}
