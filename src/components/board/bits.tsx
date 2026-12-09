import { Link, useLocation } from "@tanstack/react-router";
import type { IdeaSummary } from "../../ideas/db.server";
import { CATEGORIES, DELETED_MEMBER, STATUSES, type StatusData, eventDateParts, formatEventDate } from "../../ideas/domain";

export function StatusBadge({ state }: { state: StatusData }) {
  return (
    <span className="status" data-status={state.status}>
      {STATUSES[state.status].label}
    </span>
  );
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * One idea on the board. The whole card is the link. Its tile counts who would
 * join, until the idea has happened: then the date is what matters.
 */
export function IdeaCard({ idea }: { idea: IdeaSummary }) {
  const { state } = idea;
  return (
    <li>
      <Link to="/ideas/$id" params={{ id: String(idea.id) }} className="idea-card">
        {state.status === "done" ? (
          <DateTile ymd={state.eventDate} />
        ) : (
          <span className="idea-tile">
            <strong>{idea.joins}</strong>
            <span>would join</span>
          </span>
        )}
        <span className="idea-card-main">
          <span className="idea-card-title">{idea.title}</span>
          {state.status === "planned" && <span className="idea-card-date">{formatEventDate(state.eventDate)}</span>}
          <span className="idea-meta">
            <StatusBadge state={state} />
            <span>{CATEGORIES[idea.category].label}</span>
            <span>by {idea.author ?? DELETED_MEMBER}</span>
            {state.status === "done" && idea.joins > 0 && <span>{plural(idea.joins, "person joined", "people joined")}</span>}
            <span>{plural(idea.comments, "comment", "comments")}</span>
          </span>
        </span>
      </Link>
    </li>
  );
}

function DateTile({ ymd }: { ymd: string }) {
  const { day, month, year } = eventDateParts(ymd);
  return (
    <time className="idea-tile" dateTime={ymd}>
      <span>{month}</span>
      <strong>{day}</strong>
      <span>{year}</span>
    </time>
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
