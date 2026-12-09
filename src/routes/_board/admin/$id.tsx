import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorNote, StatusBadge } from "../../../components/board/bits";
import { useAction } from "../../../components/board/useAction";
import { type AdminIdea, getAdminIdea, hideComment, mergeInto, saveIdea, setHidden } from "../../../ideas/admin.functions";
import {
  type CommentId,
  DELETED_MEMBER,
  HELP_KINDS,
  type IdeaId,
  type IdeaStatus,
  LIMITS,
  STATUSES,
  type StatusDraft,
  type VoterEmail,
  asStatus,
  formatDay,
  planMove,
  statusChoices,
} from "../../../ideas/domain";
import { siteName } from "../../../site";

export const Route = createFileRoute("/_board/admin/$id")({
  loader: ({ params }) => getAdminIdea({ data: { id: params.id } }),
  head: () => ({ meta: [{ title: `Edit idea · Ideas · ${siteName}` }, { name: "robots", content: "noindex" }] }),
  component: AdminIdeaPage,
});

function AdminIdeaPage() {
  const { idea, comments, help, feedback, targets } = Route.useLoaderData();
  const merged = idea.mergedInto !== null;

  return (
    <div className="admin" key={idea.id}>
      <Link to="/admin" className="board-back" activeOptions={{ exact: true }}>
        ← All ideas
      </Link>
      <header className="idea-head">
        <h1>
          #{idea.id} {idea.title}
        </h1>
        <p className="idea-meta">
          <StatusBadge state={idea.state} />
          {idea.hidden && <span className="flag">Hidden</span>}
          <span>by {idea.author ?? DELETED_MEMBER}</span>
          <span>{idea.joins} would join</span>
          <Link to="/ideas/$id" params={{ id: String(idea.id) }}>
            Public page
          </Link>
        </p>
      </header>
      <p className="prose idea-body">{idea.body}</p>

      {merged ? (
        <p className="notice">
          Merged into{" "}
          <Link to="/admin/$id" params={{ id: String(idea.mergedInto) }}>
            #{idea.mergedInto} {idea.mergedIntoTitle}
          </Link>
          . Its joins and help offers moved there.
        </p>
      ) : (
        <StatusForm idea={idea} />
      )}

      <section className="admin-block">
        <h2>Visibility</h2>
        <p>{idea.hidden ? "Hidden: only you can see it." : "Public: anyone can see it."}</p>
        <HideIdea id={idea.id} hidden={idea.hidden} />
      </section>

      {!merged && <MergeForm id={idea.id} targets={targets} />}

      <section className="admin-block">
        <h2>Help offers ({help.length})</h2>
        {help.length ? (
          <ul className="admin-people">
            {help.map((offer) => (
              <li key={`${offer.kind}-${offer.email ?? offer.githubLogin ?? offer.name}`}>
                <strong>{HELP_KINDS[offer.kind].label}</strong>
                <span>{offer.name ?? "No name yet"}</span>
                {offer.email ? <a href={`mailto:${offer.email}`}>{offer.email}</a> : <span>No email</span>}
                {offer.githubLogin && (
                  <a href={`https://github.com/${offer.githubLogin}`} target="_blank" rel="noopener">
                    @{offer.githubLogin}
                  </a>
                )}
                {offer.note && <span className="prose">{offer.note}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p>Nobody has offered yet.</p>
        )}
      </section>

      <section className="admin-block">
        <h2>Feedback ({feedback.length})</h2>
        {feedback.length ? (
          <>
            <p>Average rating: {(feedback.reduce((sum, entry) => sum + entry.rating, 0) / feedback.length).toFixed(1)} out of 5</p>
            <ul className="admin-people">
              {feedback.map((entry) => (
                <li key={`${entry.name}-${entry.createdAt}`}>
                  <strong>{entry.rating}/5</strong>
                  <span>{entry.name ?? "No name yet"}</span>
                  <span>{formatDay(entry.createdAt)}</span>
                  {entry.body && <span className="prose">{entry.body}</span>}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>No feedback yet. Members can give it once the idea is Done.</p>
        )}
      </section>

      <section className="admin-block">
        <h2>Comments ({comments.length})</h2>
        <ol className="comment-list">
          {comments.map((comment) => (
            <li key={comment.id} className="comment" data-hidden={comment.hidden ? "" : undefined}>
              <p className="comment-by">
                <strong>{comment.author ?? DELETED_MEMBER}</strong> <span>{formatDay(comment.createdAt)}</span>
                {comment.hidden && <span className="flag">Hidden</span>}
              </p>
              <p className="prose">{comment.body}</p>
              <HideComment id={comment.id} hidden={comment.hidden} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

const EMAIL_NOTE: Record<VoterEmail, string> = {
  planned: "Saving will email everyone who joined: it's happening, with the date and link.",
  done: "Saving will email everyone who joined to ask for feedback.",
};

/** Status, its details and the official reply, saved together. */
function StatusForm({ idea }: { idea: AdminIdea["idea"] }) {
  const from = idea.state.status;
  const [draft, setDraft] = useState<StatusDraft>({
    status: from,
    eventDate: "eventDate" in idea.state ? idea.state.eventDate : "",
    eventUrl: ("eventUrl" in idea.state && idea.state.eventUrl) || "",
    recapUrl: ("recapUrl" in idea.state && idea.state.recapUrl) || "",
  });
  const [reply, setReply] = useState(idea.officialReply?.text ?? "");
  const [saved, setSaved] = useState(false);
  const save = useAction(
    (data: { id: IdeaId; state: StatusDraft; reply: string }) => saveIdea({ data }),
    () => setSaved(true),
  );
  const set = (patch: Partial<StatusDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const move = planMove(from, draft.status);
  const dated = draft.status === "planned" || draft.status === "done";

  return (
    <form
      className="admin-block board-form"
      onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        void save.run({ id: idea.id, state: draft, reply });
      }}
    >
      <h2>Reply and status</h2>
      <label className="field">
        <span className="field-label">Official reply (public, pinned at the top)</span>
        <textarea
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          maxLength={LIMITS.reply}
          rows={4}
          required={STATUSES[draft.status].requiresReply}
        />
      </label>
      <label className="field">
        <span className="field-label">Status</span>
        <select value={draft.status} onChange={(e) => set({ status: asStatus(e.target.value) ?? from })}>
          {statusChoices(from).map((status: IdeaStatus) => (
            <option key={status} value={status}>
              {STATUSES[status].label}
              {status === from ? " (current)" : ""}
            </option>
          ))}
        </select>
      </label>
      {dated && (
        <>
          <label className="field">
            <span className="field-label">Event date</span>
            <input type="date" value={draft.eventDate} onChange={(e) => set({ eventDate: e.target.value })} required />
          </label>
          <label className="field">
            <span className="field-label">Event link, e.g. Luma (optional)</span>
            <input type="url" value={draft.eventUrl} onChange={(e) => set({ eventUrl: e.target.value })} maxLength={LIMITS.url} placeholder="https://luma.com/…" />
          </label>
        </>
      )}
      {draft.status === "done" && (
        <label className="field">
          <span className="field-label">Recap link (optional)</span>
          <input type="url" value={draft.recapUrl} onChange={(e) => set({ recapUrl: e.target.value })} maxLength={LIMITS.url} placeholder="https://…" />
        </label>
      )}
      {move.kind === "move" && <p className="field-hint">{move.email ? EMAIL_NOTE[move.email] : "Saving sends no email."}</p>}
      <ErrorNote error={save.error} />
      <div className="form-row">
        <button type="submit" className="btn btn-ink" disabled={save.pending}>
          {save.pending ? "Saving…" : "Save"}
        </button>
        <span className="form-saved" role="status">
          {saved && !save.pending ? "Saved." : ""}
        </span>
      </div>
    </form>
  );
}

function HideIdea({ id, hidden }: { id: IdeaId; hidden: boolean }) {
  const toggle = useAction((next: boolean) => setHidden({ data: { id, hidden: next } }));
  return (
    <>
      <button type="button" className="btn btn-sm" disabled={toggle.pending} onClick={() => void toggle.run(!hidden)}>
        {hidden ? "Show idea" : "Hide idea"}
      </button>
      <ErrorNote error={toggle.error} />
    </>
  );
}

function MergeForm({ id, targets }: { id: IdeaId; targets: AdminIdea["targets"] }) {
  const [into, setInto] = useState("");
  const merge = useAction((target: IdeaId) => mergeInto({ data: { id, into: target } }));
  const target = targets.find((t) => String(t.id) === into);
  return (
    <form
      className="admin-block board-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (target && window.confirm(`Merge into #${target.id} ${target.title}? You can't undo a merge.`)) void merge.run(target.id);
      }}
    >
      <h2>Merge into another idea</h2>
      <p>For duplicates. Joins and help offers move to the other idea (nobody is counted twice) and this page points there. You can't undo a merge.</p>
      <label className="field">
        <span className="field-label">Merge into</span>
        <select value={into} onChange={(e) => setInto(e.target.value)} required>
          <option value="">Pick an idea…</option>
          {targets.map((t) => (
            <option key={t.id} value={t.id}>
              #{t.id} {t.title}
            </option>
          ))}
        </select>
      </label>
      <ErrorNote error={merge.error} />
      <button type="submit" className="btn btn-sm btn-danger" disabled={merge.pending || !target}>
        {merge.pending ? "Merging…" : target ? `Merge into #${target.id}` : "Merge"}
      </button>
    </form>
  );
}

function HideComment({ id, hidden }: { id: CommentId; hidden: boolean }) {
  const toggle = useAction((next: boolean) => hideComment({ data: { commentId: id, hidden: next } }));
  return (
    <>
      <button type="button" className="btn btn-sm" disabled={toggle.pending} onClick={() => void toggle.run(!hidden)}>
        {hidden ? "Show comment" : "Hide comment"}
      </button>
      <ErrorNote error={toggle.error} />
    </>
  );
}
