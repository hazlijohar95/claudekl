import { Link, createFileRoute } from "@tanstack/react-router";
import { StatusBadge, plural } from "../../../components/board/bits";
import { getAdminBoard } from "../../../ideas/admin.functions";
import { CATEGORIES, DELETED_MEMBER, formatDay } from "../../../ideas/domain";
import { siteName } from "../../../site";

export const Route = createFileRoute("/_board/admin/")({
  loader: () => getAdminBoard(),
  head: () => ({ meta: [{ title: `Admin · Ideas · ${siteName}` }, { name: "robots", content: "noindex" }] }),
  component: AdminBoard,
});

function AdminBoard() {
  const ideas = Route.useLoaderData();
  return (
    <>
      <div className="board-head">
        <h1>
          Admin<em>.</em>
        </h1>
        <p className="board-lede">Every idea, newest first, including hidden and merged ones. Open one to reply, change its status, hide or merge it.</p>
      </div>
      {ideas.length ? (
        <ul className="admin-list">
          {ideas.map((idea) => (
            <li key={idea.id}>
              <Link to="/admin/$id" params={{ id: String(idea.id) }} className="admin-row">
                <span className="admin-row-title">
                  #{idea.id} {idea.title}
                </span>
                <span className="idea-meta">
                  <StatusBadge state={idea.state} />
                  {idea.hidden && <span className="flag">Hidden</span>}
                  {idea.mergedInto && <span className="flag">Merged into #{idea.mergedInto}</span>}
                  <span>{CATEGORIES[idea.category].label}</span>
                  <span>by {idea.author ?? DELETED_MEMBER}</span>
                  <span>{formatDay(idea.createdAt)}</span>
                </span>
                <span className="admin-counts">
                  <span>{idea.joins} would join</span>
                  <span>{plural(idea.helpers, "helper", "helpers")}</span>
                  <span>{plural(idea.comments, "comment", "comments")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="board-empty">No ideas yet.</p>
      )}
    </>
  );
}
