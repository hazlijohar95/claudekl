import { Link, createFileRoute } from "@tanstack/react-router";
import { IdeaCard } from "../../../components/board/bits";
import { getBoard } from "../../../ideas/board.functions";
import { BOARD_VIEWS, type BoardView, CATEGORIES, CATEGORY_KEYS, type Category, VIEW_KEYS, asBoardView, asCategory } from "../../../ideas/domain";
import { siteUrl } from "../../../site";

type BoardSearch = { view?: BoardView; category?: Category };

export const Route = createFileRoute("/_board/ideas/")({
  validateSearch: (search): BoardSearch => ({
    view: asBoardView(search.view) ?? undefined,
    category: asCategory(search.category) ?? undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getBoard({ data: { view: deps.view ?? "open", category: deps.category ?? null } }),
  head: () => ({
    meta: [{ name: "description", content: "Share what you want from Claude Community Kuala Lumpur, and join the ideas you'd turn up for." }],
    links: [{ rel: "canonical", href: `${siteUrl}/ideas` }],
  }),
  component: Board,
});

const EMPTY: Record<BoardView, string> = {
  open: "No open ideas yet. Yours could be the first.",
  planned: "Nothing is planned yet. Join an idea to help it get there.",
  done: "Nothing has happened yet. Join an open idea to help one get there.",
  not_now: "No ideas are parked as Not now.",
};

function Board() {
  const ideas = Route.useLoaderData();
  const { view = "open", category } = Route.useSearch();

  return (
    <>
      <div className="board-head">
        <h1>
          Ideas<em>.</em>
        </h1>
        <p className="board-lede">
          Tell us what you want from the community. Others tap <strong>I'd join</strong>, the organiser replies, and when an idea turns{" "}
          <strong>Planned</strong>, it's happening.
        </p>
        <Link to="/ideas/new" className="btn btn-ink">
          Share an idea <span aria-hidden="true">→</span>
        </Link>
      </div>

      <nav className="board-tabs" aria-label="Status">
        {VIEW_KEYS.map((key) => (
          <Link
            key={key}
            to="/ideas"
            search={{ view: key === "open" ? undefined : key, category }}
            aria-current={key === view ? "page" : undefined}
            activeOptions={{ explicitUndefined: true }}
            resetScroll={false}
          >
            {BOARD_VIEWS[key].label}
          </Link>
        ))}
      </nav>
      <nav className="board-chips" aria-label="Category">
        <Link
          to="/ideas"
          search={{ view: view === "open" ? undefined : view, category: undefined }}
          aria-current={category ? undefined : "page"}
          activeOptions={{ explicitUndefined: true }}
          resetScroll={false}
        >
          All
        </Link>
        {CATEGORY_KEYS.map((key) => (
          <Link
            key={key}
            to="/ideas"
            search={{ view: view === "open" ? undefined : view, category: key }}
            aria-current={key === category ? "page" : undefined}
            activeOptions={{ explicitUndefined: true }}
            resetScroll={false}
          >
            {CATEGORIES[key].label}
          </Link>
        ))}
      </nav>

      {ideas.length ? (
        <ul className="idea-list">
          {ideas.map((idea) => (
            <IdeaCard key={idea.id} idea={idea} />
          ))}
        </ul>
      ) : (
        <p className="board-empty">
          {category ? (
            <>
              No {CATEGORIES[category].label.toLowerCase()} ideas here.{" "}
              <Link to="/ideas" search={{ view: view === "open" ? undefined : view, category: undefined }} resetScroll={false}>
                Show all categories
              </Link>
            </>
          ) : (
            <>
              {EMPTY[view]}
              {view === "open" && (
                <Link to="/ideas" search={{ view: "done" }}>
                  See what already happened <span aria-hidden="true">→</span>
                </Link>
              )}
            </>
          )}
        </p>
      )}
    </>
  );
}
