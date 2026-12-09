import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorNote } from "../../../components/board/bits";
import { useAction } from "../../../components/board/useAction";
import { postIdea } from "../../../ideas/board.functions";
import { CATEGORIES, CATEGORY_KEYS, type Category, LIMITS } from "../../../ideas/domain";
import { siteName } from "../../../site";

export const Route = createFileRoute("/_board/ideas/new")({
  beforeLoad: ({ context, location }) => {
    if (!context.viewer) throw redirect({ to: "/signin", search: { next: location.href } });
  },
  head: () => ({ meta: [{ title: `New idea · Ideas · ${siteName}` }] }),
  component: NewIdea,
});

function NewIdea() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<Category>("event");
  const post = useAction(
    (data: { title: string; body: string; category: Category }) => postIdea({ data }),
    ({ id }) => navigate({ to: "/ideas/$id", params: { id: String(id) } }),
  );

  return (
    <>
      <Link to="/ideas" className="board-back" activeOptions={{ exact: true }}>
        ← All ideas
      </Link>
      <div className="board-head">
        <h1>
          Share an idea<em>.</em>
        </h1>
        <p className="board-lede">It goes on the board straight away. Others can join it, and the organiser will reply.</p>
      </div>

      <form
        className="board-form"
        onSubmit={(e) => {
          e.preventDefault();
          void post.run({ title, body, category });
        }}
      >
        <label className="field">
          <span className="field-label">What's the idea?</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={LIMITS.title}
            required
            placeholder="Claude workshop for healthcare"
            enterKeyHint="next"
          />
          <span className="field-hint">
            {title.length}/{LIMITS.title}
          </span>
        </label>

        <fieldset className="field">
          <legend className="field-label">What kind of idea is it?</legend>
          <div className="choices">
            {CATEGORY_KEYS.map((key) => (
              <label key={key} className="choice">
                <input type="radio" name="category" value={key} checked={category === key} onChange={() => setCategory(key)} />
                <span>
                  <strong>{CATEGORIES[key].label}</strong>
                  <small>{CATEGORIES[key].hint}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <span className="field-label">Tell us more</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={LIMITS.body}
            required
            rows={6}
            placeholder="Who is it for? What would people learn or do?"
          />
          <span className="field-hint">
            {body.length}/{LIMITS.body}
          </span>
        </label>

        <ErrorNote error={post.error} />
        <button type="submit" className="btn btn-ink" disabled={post.pending}>
          {post.pending ? "Posting…" : "Post idea"}
        </button>
      </form>
    </>
  );
}
