import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { Turnstile } from "../../../components/board/Turnstile";
import { ErrorNote } from "../../../components/board/bits";
import { useAction } from "../../../components/board/useAction";
import { getSignInOptions, requestSignInLink } from "../../../ideas/auth.functions";
import { LIMITS, parseNext } from "../../../ideas/domain";
import { siteName } from "../../../site";

const PROBLEMS: Record<string, string> = {
  github: "GitHub sign-in didn't finish. Try again, or use your email.",
  cooldown: "This account was deleted in the last 24 hours. You can sign in again once 24 hours have passed.",
};

export const Route = createFileRoute("/_board/signin/")({
  validateSearch: (search): { next?: string; problem?: string } => ({
    next: typeof search.next === "string" ? search.next : undefined,
    problem: typeof search.problem === "string" ? search.problem : undefined,
  }),
  beforeLoad: ({ context, search }) => {
    if (context.viewer) throw redirect({ href: parseNext(search.next) });
  },
  loader: () => getSignInOptions(),
  head: () => ({ meta: [{ title: `Sign in · Ideas · ${siteName}` }] }),
  component: SignIn,
});

function SignIn() {
  const { turnstileSiteKey, github } = Route.useLoaderData();
  const search = Route.useSearch();
  const next = parseNext(search.next);
  const [turnstile, setTurnstile] = useState<string | null>(null);
  // A Turnstile token works once, so each attempt gets a fresh widget.
  const [attempt, setAttempt] = useState(0);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const onToken = useCallback((token: string | null) => setTurnstile(token), []);
  const send = useAction(
    async (data: { email: string; turnstile: string; next: string }) => {
      const result = await requestSignInLink({ data });
      if (!result.ok) {
        setTurnstile(null);
        setAttempt((n) => n + 1);
      }
      return result;
    },
    (_, data) => setSentTo(data.email),
  );

  if (sentTo) {
    return (
      <div className="board-head board-narrow">
        <h1>
          Check your inbox<em>.</em>
        </h1>
        <p className="board-lede">
          We sent a sign-in link to <strong>{sentTo}</strong>. It works once, for the next 15 minutes. If it isn't there, look in spam.
        </p>
        <button type="button" className="btn btn-sm" onClick={() => setSentTo(null)}>
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <div className="board-narrow">
      <div className="board-head">
        <h1>
          Sign in<em>.</em>
        </h1>
        <p className="board-lede">To share an idea, join one or comment. No password needed.</p>
      </div>
      <ErrorNote error={search.problem ? (PROBLEMS[search.problem] ?? null) : null} />

      <form
        className="board-form"
        onSubmit={(e) => {
          e.preventDefault();
          // Read from the field, not state: anything typed before the page hydrated is kept.
          const email = new FormData(e.currentTarget).get("email");
          if (turnstile && typeof email === "string") void send.run({ email, turnstile, next });
        }}
      >
        <label className="field">
          <span className="field-label">Your email</span>
          <input
            type="email"
            name="email"
            maxLength={LIMITS.email}
            required
            autoComplete="email"
            inputMode="email"
            placeholder="you@example.com"
          />
        </label>
        <Turnstile key={attempt} siteKey={turnstileSiteKey} onToken={onToken} />
        <ErrorNote error={send.error} />
        <button type="submit" className="btn btn-ink" disabled={send.pending || !turnstile}>
          {send.pending ? "Sending…" : "Email me a sign-in link"}
        </button>
      </form>

      {github && (
        <>
          <p className="board-or">or</p>
          <a className="btn" href={`/auth/github?next=${encodeURIComponent(next)}`}>
            Continue with GitHub
          </a>
        </>
      )}

      <p className="board-privacy">
        We use your email only to sign you in and to send updates about ideas you joined. It is never shown publicly. You can turn updates off
        or delete your account at any time.
      </p>
    </div>
  );
}
