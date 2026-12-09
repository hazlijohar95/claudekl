import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorNote } from "../../components/board/bits";
import { useAction } from "../../components/board/useAction";
import { getAccount, saveDisplayName } from "../../ideas/auth.functions";
import { LIMITS, parseNext } from "../../ideas/domain";
import { siteName } from "../../site";

export const Route = createFileRoute("/_board/welcome")({
  validateSearch: (search): { next?: string } => ({ next: typeof search.next === "string" ? search.next : undefined }),
  beforeLoad: ({ context, search }) => {
    if (!context.viewer) throw redirect({ to: "/signin", search: { next: search.next } });
    if (context.viewer.name !== null) throw redirect({ href: parseNext(search.next) });
  },
  loader: () => getAccount(),
  head: () => ({ meta: [{ title: `Welcome · Ideas · ${siteName}` }] }),
  component: Welcome,
});

/** First sign-in: pick the name shown next to your ideas and comments. */
function Welcome() {
  const account = Route.useLoaderData();
  const navigate = useNavigate();
  const next = parseNext(Route.useSearch().next);
  const [name, setName] = useState(account?.githubLogin ?? "");
  const save = useAction(
    (data: { name: string }) => saveDisplayName({ data }),
    () => navigate({ href: next, replace: true }),
  );

  return (
    <div className="board-narrow">
      <div className="board-head">
        <h1>
          Welcome<em>.</em>
        </h1>
        <p className="board-lede">What should we call you? This name appears next to your ideas and comments.</p>
      </div>
      <form
        className="board-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save.run({ name });
        }}
      >
        <label className="field">
          <span className="field-label">Display name</span>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.name} required autoComplete="nickname" placeholder="Aina" />
        </label>
        <ErrorNote error={save.error} />
        <button type="submit" className="btn btn-ink" disabled={save.pending}>
          {save.pending ? "Saving…" : "Continue"}
        </button>
      </form>
    </div>
  );
}
