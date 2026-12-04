import { Link, useLocation } from "@tanstack/react-router";
import type { IdeaSummary } from "../../ideas/db.server";
import { CATEGORIES, DELETED_MEMBER, STATUSES, type StatusData, formatEventDate } from "../../ideas/domain";

export function StatusBadge({ state }: { state: StatusData }) {
  return (
    <span className="status" data-status={state.status}>
      {STATUSES[state.status].label}
    </span>
  );
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One idea on the board. The whole card is the link. */
export function IdeaCard({ idea }: { idea: IdeaSummary }) {
  return (
    <li>
      <Link to="/ideas/$id" params={{ id: String(idea.id) }} className="idea-card">
        <span className="idea-joins">
          <strong>{idea.joins}</strong>
          <span>would join</span>
        </span>
        <span className="idea-card-main">
          <span className="idea-card-title">{idea.title}</span>
          {"eventDate" in idea.state && <span className="idea-card-date">{formatEventDate(idea.state.eventDate)}</span>}
          <span className="idea-meta">
            <StatusBadge state={idea.state} />
            <span>{CATEGORIES[idea.category].label}</span>
            <span>by {idea.author ?? DELETED_MEMBER}</span>
            <span>{plural(idea.comments, "comment", "comments")}</span>
          </span>
        </span>
      </Link>
    </li>
  );
}

/** A refusal from the server, read out to screen readers as it appears. */
export function ErrorNote({ error }: { error: string | null }) {
  return (
    <p className="form-error" role="alert">
      {error}
    </p>
  );
}

/** Sends a signed-out visitor to sign in, and back to this page afterwards. */
export function SignInLink({ children, className }: { children: string; className?: string }) {
  const next = useLocation({ select: (location) => location.href });
  return (
    <Link to="/signin" search={{ next }} className={className}>
      {children}
    </Link>
  );
}
