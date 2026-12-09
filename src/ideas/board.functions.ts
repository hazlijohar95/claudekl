// What members read and do on the board. Anyone can call these directly, so
// each one checks who is asking and parses its input.

import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import {
  type Comment,
  type IdeaDetail,
  type IdeaSummary,
  type Standing,
  addComment,
  createIdea,
  getIdea,
  helpCounts,
  listComments,
  listIdeas,
  saveFeedback,
  setHelpOffer,
  setVote,
  standingOf,
} from "./db.server";
import {
  type BoardView,
  type Category,
  type HelpKind,
  type IdeaId,
  type Result,
  asBoardView,
  asCategory,
  fail,
  isRecord,
  ok,
  parseCommentBody,
  parseFeedback,
  parseHelpOffer,
  parseIdeaId,
  parseNewIdea,
} from "./domain";
import { newIdeaMail, sendToAll } from "./email.server";
import { adminEmails, currentUser, isAdmin, requireMember, siteOrigin } from "./session.server";
import { wire } from "./wire";

export const getBoard = createServerFn({ method: "GET" })
  .validator(wire<{ view: BoardView; category: Category | null }>())
  .handler(async ({ data }): Promise<IdeaSummary[]> => {
    const query = isRecord(data) ? data : {};
    return listIdeas(env.DB, asBoardView(query.view) ?? "open", asCategory(query.category));
  });

export type IdeaPage = {
  idea: IdeaDetail;
  help: Record<HelpKind, number>;
  comments: Comment[];
  /** What the viewer has done here; null when signed out. */
  mine: Standing | null;
};

export const getIdeaPage = createServerFn({ method: "GET" })
  .validator(wire<{ id: string }>())
  .handler(async ({ data }): Promise<IdeaPage> => {
    const id = parseIdeaId(isRecord(data) ? data.id : null);
    if (!id) throw notFound();
    const user = await currentUser();
    const idea = await getIdea(env.DB, id);
    // A hidden idea exists only for the organiser.
    if (!idea || (idea.hidden && !(user && isAdmin(user)))) throw notFound();
    const [help, comments, mine] = await Promise.all([
      helpCounts(env.DB, id),
      listComments(env.DB, id, false),
      user ? standingOf(env.DB, id, user.id) : null,
    ]);
    return { idea, help, comments, mine };
  });

export const postIdea = createServerFn({ method: "POST" })
  .validator(wire<{ title: string; body: string; category: string }>())
  .handler(async ({ data }): Promise<Result<{ id: IdeaId }>> => {
    const member = await requireMember();
    if (!member.ok) return member;
    const idea = parseNewIdea(data);
    if (!idea.ok) return idea;
    const id = await createIdea(env.DB, member.value.id, idea.value, Date.now());
    if (!id) return fail("You've shared a lot of ideas today. Come back tomorrow for more.");
    sendToAll(await adminEmails(), newIdeaMail({ title: idea.value.title, author: member.value.name }, `${siteOrigin()}/ideas/${id}`));
    return ok({ id });
  });

/** An idea members can still act on: it exists, isn't hidden and wasn't merged away. */
async function openIdea(raw: unknown): Promise<Result<IdeaDetail>> {
  const id = parseIdeaId(isRecord(raw) ? raw.id : null);
  const idea = id ? await getIdea(env.DB, id) : null;
  if (!idea || idea.hidden) return fail("This idea was hidden or removed. Go back to all ideas to find another.");
  if (idea.mergedInto) return fail("This idea was merged into another one. Open that one instead.");
  return ok(idea);
}

export const setJoined = createServerFn({ method: "POST" })
  .validator(wire<{ id: IdeaId; joined: boolean }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    const member = await requireMember();
    if (!member.ok) return member;
    const idea = await openIdea(data);
    if (!idea.ok) return idea;
    if (idea.value.state.status === "done") return fail("This idea has already happened. Reload the page to give feedback instead.");
    await setVote(env.DB, idea.value.id, member.value.id, isRecord(data) && data.joined === true);
    return ok(null);
  });

export const offerHelp = createServerFn({ method: "POST" })
  .validator(wire<{ id: IdeaId; kinds: HelpKind[]; note: string }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    const member = await requireMember();
    if (!member.ok) return member;
    const idea = await openIdea(data);
    if (!idea.ok) return idea;
    if (idea.value.state.status === "done") return fail("This idea has already happened. Reload the page to give feedback instead.");
    const offer = parseHelpOffer(data);
    if (!offer.ok) return offer;
    await setHelpOffer(env.DB, idea.value.id, member.value.id, offer.value, Date.now());
    return ok(null);
  });

export const postComment = createServerFn({ method: "POST" })
  .validator(wire<{ id: IdeaId; body: string }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    const member = await requireMember();
    if (!member.ok) return member;
    const idea = await openIdea(data);
    if (!idea.ok) return idea;
    const body = parseCommentBody(isRecord(data) ? data.body : null);
    if (!body.ok) return body;
    const added = await addComment(env.DB, idea.value.id, member.value.id, body.value, Date.now());
    return added ? ok(null) : fail("You've commented a lot today. Come back tomorrow.");
  });

export const sendFeedback = createServerFn({ method: "POST" })
  .validator(wire<{ id: IdeaId; rating: number; body: string }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    const member = await requireMember();
    if (!member.ok) return member;
    const idea = await openIdea(data);
    if (!idea.ok) return idea;
    if (idea.value.state.status !== "done") return fail("Feedback opens once this has happened.");
    const feedback = parseFeedback(data);
    if (!feedback.ok) return feedback;
    await saveFeedback(env.DB, idea.value.id, member.value.id, feedback.value, Date.now());
    return ok(null);
  });
