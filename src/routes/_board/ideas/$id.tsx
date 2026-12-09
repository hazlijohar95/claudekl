import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorNote, SignInLink, StatusBadge, plural } from "../../../components/board/bits";
import { useAction } from "../../../components/board/useAction";
import { type IdeaPage, getIdeaPage, offerHelp, postComment, sendFeedback, setJoined } from "../../../ideas/board.functions";
import {
  CATEGORIES,
  DELETED_MEMBER,
  HELP_KEYS,
  HELP_KINDS,
  type HelpKind,
  type IdeaId,
  LIMITS,
  type StatusData,
  formatDay,
  formatEventDate,
} from "../../../ideas/domain";
import { siteName } from "../../../site";

export const Route = createFileRoute("/_board/ideas/$id")({
  loader: ({ params }) => getIdeaPage({ data: { id: params.id } }),
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: `${loaderData.idea.title} · Ideas · ${siteName}` }] : [] }),
  component: IdeaView,
});

function IdeaView() {
  const { idea, help, comments, mine } = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const merged = idea.mergedInto !== null;
  // Once it has happened there is nothing left to join or help with; feedback takes their place.
  const happened = idea.state.status === "done";

  return (
    <article className="idea" key={idea.id}>
      <Link to="/ideas" className="board-back" activeOptions={{ exact: true }}>
        ← All ideas
      </Link>

      {idea.hidden && <p className="notice">Hidden. Only you, the organiser, can see this page.</p>}
      {idea.mergedInto && (
        <p className="notice">
          This idea was merged into{" "}
          <Link to="/ideas/$id" params={{ id: String(idea.mergedInto) }}>
            {idea.mergedIntoTitle}
          </Link>
          . Join and comment there.
        </p>
      )}

      <header className="idea-head">
        <h1>{idea.title}</h1>
        <p className="idea-meta">
          <StatusBadge state={idea.state} />
          <span>{CATEGORIES[idea.category].label}</span>
          <span>by {idea.author ?? DELETED_MEMBER}</span>
          <span>{formatDay(idea.createdAt)}</span>
        </p>
      </header>

      <StatusBanner state={idea.state} />

      {idea.officialReply && (
        <section className="reply" aria-labelledby="reply-title">
          <h2 id="reply-title">Organiser's reply</h2>
          <p className="prose">{idea.officialReply.text}</p>
          <p className="reply-date">{formatDay(idea.officialReply.at)}</p>
        </section>
      )}

      <p className="prose idea-body">{idea.body}</p>

      {!merged && (
        <>
          {(!happened || idea.joins > 0) && (
            <JoinBar id={idea.id} joins={idea.joins} joined={mine?.joined ?? false} open={!happened} signedIn={mine !== null} />
          )}
          {happened ? <FeedbackSection id={idea.id} mine={mine} /> : <HelpSection id={idea.id} counts={help} mine={mine} />}
        </>
      )}

      <section className="comments" aria-labelledby="comments-title">
        <h2 id="comments-title">{plural(comments.length, "comment", "comments")}</h2>
        <ol className="comment-list">
          {comments.map((comment) => (
            <li key={comment.id} className="comment">
              <p className="comment-by">
                <strong>{comment.author ?? DELETED_MEMBER}</strong> <span>{formatDay(comment.createdAt)}</span>
              </p>
              <p className="prose">{comment.body}</p>
            </li>
          ))}
        </ol>
        {merged ? null : mine ? <CommentForm id={idea.id} /> : <SignInLink className="btn btn-sm">Sign in to comment</SignInLink>}
      </section>

      {viewer?.isAdmin && (
        <Link to="/admin/$id" params={{ id: String(idea.id) }} className="btn btn-sm">
          Manage this idea
        </Link>
      )}
    </article>
  );
}

function StatusBanner({ state }: { state: StatusData }) {
  if (state.status === "planned") {
    return (
      <section className="banner" data-status="planned">
        <div>
          <strong>It's happening.</strong> {formatEventDate(state.eventDate)}
        </div>
        {state.eventUrl && (
          <a className="btn btn-sm" href={state.eventUrl} target="_blank" rel="noopener">
            RSVP <span aria-hidden="true">→</span>
          </a>
        )}
      </section>
    );
  }
  if (state.status === "done") {
    return (
      <section className="banner" data-status="done">
        <div>
          <strong>This happened.</strong> {formatEventDate(state.eventDate)}
        </div>
        {state.recapUrl ? (
          <a className="btn btn-sm" href={state.recapUrl} target="_blank" rel="noopener">
            See the recap <span aria-hidden="true">→</span>
          </a>
        ) : (
          state.eventUrl && (
            <a className="btn btn-sm" href={state.eventUrl} target="_blank" rel="noopener">
              Event page <span aria-hidden="true">→</span>
            </a>
          )
        )}
      </section>
    );
  }
  if (state.status === "not_now") {
    return (
      <section className="banner" data-status="not_now">
        <div>
          <strong>Not now.</strong> The organiser explains why below. It can come back if more people join.
        </div>
      </section>
    );
  }
  return null;
}

function JoinBar({ id, joins, joined, open, signedIn }: { id: IdeaId; joins: number; joined: boolean; open: boolean; signedIn: boolean }) {
  const join = useAction((next: boolean) => setJoined({ data: { id, joined: next } }));
  return (
    <section className="join-bar" aria-label="Join this idea">
      <p className="join-count">
        <strong>{joins}</strong> {joins === 1 ? "person" : "people"} {open ? "would join" : "joined"}
      </p>
      {open &&
        (signedIn ? (
          <button
            type="button"
            className={joined ? "btn" : "btn btn-ink"}
            aria-pressed={joined}
            disabled={join.pending}
            onClick={() => void join.run(!joined)}
          >
            {joined ? "✓ You'd join" : "I'd join"}
          </button>
        ) : (
          <SignInLink className="btn btn-ink">I'd join</SignInLink>
        ))}
      {open && <p className="join-note">{joined ? "If this gets a date, we'll email you, unless updates are off in Account." : "Tap if you'd turn up. It tells the organiser what to run."}</p>}
      <ErrorNote error={join.error} />
    </section>
  );
}

function HelpSection({ id, counts, mine }: { id: IdeaId; counts: Record<HelpKind, number>; mine: IdeaPage["mine"] }) {
  const [kinds, setKinds] = useState<HelpKind[]>(mine?.help.kinds ?? []);
  const [note, setNote] = useState(mine?.help.note ?? "");
  const [saved, setSaved] = useState(false);
  // Starts open for someone who already offered; after that the member opens and closes it.
  const [startsOpen] = useState(kinds.length > 0);
  const offer = useAction(
    (data: { id: IdeaId; kinds: HelpKind[]; note: string }) => offerHelp({ data }),
    () => setSaved(true),
  );
  const offered = HELP_KEYS.filter((kind) => counts[kind] > 0);

  return (
    <section className="help" aria-labelledby="help-title">
      <h2 id="help-title">Can you help make it happen?</h2>
      {offered.length > 0 && (
        <ul className="help-counts">
          {offered.map((kind) => (
            <li key={kind}>
              <strong>{counts[kind]}</strong> can {HELP_KINDS[kind].label.toLowerCase()}
            </li>
          ))}
        </ul>
      )}
      {mine ? (
        <details className="help-form" open={startsOpen}>
          <summary className="btn btn-sm">I can help</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSaved(false);
              void offer.run({ id, kinds, note });
            }}
          >
            <div className="choices">
              {HELP_KEYS.map((kind) => (
                <label key={kind} className="choice">
                  <input
                    type="checkbox"
                    checked={kinds.includes(kind)}
                    onChange={(e) => setKinds(HELP_KEYS.filter((k) => (k === kind ? e.target.checked : kinds.includes(k))))}
                  />
                  <span>
                    <strong>{HELP_KINDS[kind].label}</strong>
                    <small>{HELP_KINDS[kind].hint}</small>
                  </span>
                </label>
              ))}
            </div>
            <label className="field">
              <span className="field-label">Anything the organiser should know? (optional)</span>
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={LIMITS.note} placeholder="We have a room for 40 in Bangsar" />
            </label>
            <p className="field-hint">Only the organiser sees your name and email. Everyone else sees a count.</p>
            <ErrorNote error={offer.error} />
            <button type="submit" className="btn btn-sm" disabled={offer.pending}>
              {offer.pending ? "Saving…" : "Save my offer"}
            </button>
            <span className="form-saved" role="status">
              {saved && !offer.pending ? (kinds.length ? "Saved. Thank you!" : "Offer removed.") : ""}
            </span>
          </form>
        </details>
      ) : (
        <SignInLink className="btn btn-sm">I can help</SignInLink>
      )}
    </section>
  );
}

const RATINGS = [1, 2, 3, 4, 5] as const;

function FeedbackSection({ id, mine }: { id: IdeaId; mine: IdeaPage["mine"] }) {
  const [rating, setRating] = useState<number | null>(mine?.feedback?.rating ?? null);
  const [body, setBody] = useState(mine?.feedback?.body ?? "");
  const [sent, setSent] = useState(false);
  const send = useAction(
    (data: { id: IdeaId; rating: number; body: string }) => sendFeedback({ data }),
    () => setSent(true),
  );

  return (
    <section className="feedback" id="feedback" aria-labelledby="feedback-title">
      <h2 id="feedback-title">How was it?</h2>
      {mine ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSent(false);
            if (rating !== null) void send.run({ id, rating, body });
          }}
        >
          <fieldset className="field">
            <legend className="field-label">Your rating (1 is poor, 5 is great)</legend>
            <div className="rating">
              {RATINGS.map((n) => (
                <label key={n}>
                  <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} required />
                  <span>{n}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="field">
            <span className="field-label">What worked? What should change? (optional)</span>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={LIMITS.feedback} rows={3} />
          </label>
          <p className="field-hint">Only the organiser reads this.</p>
          <ErrorNote error={send.error} />
          <button type="submit" className="btn btn-sm" disabled={send.pending}>
            {send.pending ? "Sending…" : mine.feedback ? "Update feedback" : "Send feedback"}
          </button>
          <span className="form-saved" role="status">
            {sent && !send.pending ? "Sent. Thank you!" : ""}
          </span>
        </form>
      ) : (
        <SignInLink className="btn btn-sm">Sign in to give feedback</SignInLink>
      )}
    </section>
  );
}

function CommentForm({ id }: { id: IdeaId }) {
  const [body, setBody] = useState("");
  const [posted, setPosted] = useState(false);
  const post = useAction(
    (data: { id: IdeaId; body: string }) => postComment({ data }),
    () => {
      setBody("");
      setPosted(true);
    },
  );
  return (
    <form
      className="comment-form"
      onSubmit={(e) => {
        e.preventDefault();
        setPosted(false);
        void post.run({ id, body });
      }}
    >
      <label className="field">
        <span className="field-label">Add a comment</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={LIMITS.comment} required rows={3} />
      </label>
      <ErrorNote error={post.error} />
      <button type="submit" className="btn btn-sm" disabled={post.pending}>
        {post.pending ? "Posting…" : "Post comment"}
      </button>
      <span className="form-saved" role="status">
        {posted && !post.pending ? "Comment posted." : ""}
      </span>
    </form>
  );
}
