// The organiser's side. Every function starts with requireAdmin, which
// answers 404 to anyone else.

import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import {
  type Comment,
  type FeedbackEntry,
  type HelpContact,
  type IdeaDetail,
  type IdeaSummary,
  getIdea,
  listAllIdeas,
  listComments,
  listFeedback,
  listHelpContacts,
  mergeIdea,
  saveIdeaState,
  setCommentHidden,
  setIdeaHidden,
  voterEmails,
} from "./db.server";
import {
  type CommentId,
  type IdeaId,
  type Result,
  STATUSES,
  type StatusDraft,
  fail,
  isRecord,
  ok,
  parseCommentId,
  parseIdeaId,
  parseReply,
  parseStatusData,
  planMove,
} from "./domain";
import { VOTER_MAILS, sendToAll } from "./email.server";
import { requireAdmin, siteOrigin } from "./session.server";
import { wire } from "./wire";

export const getAdminBoard = createServerFn({ method: "GET" }).handler(async (): Promise<IdeaSummary[]> => {
  await requireAdmin();
  return listAllIdeas(env.DB);
});

export type AdminIdea = {
  idea: IdeaDetail;
  comments: Comment[];
  help: HelpContact[];
  feedback: FeedbackEntry[];
  /** Ideas this one could be merged into. */
  targets: { id: IdeaId; title: string }[];
};

async function ideaFor(raw: unknown): Promise<IdeaDetail> {
  const id = parseIdeaId(isRecord(raw) ? raw.id : null);
  const idea = id ? await getIdea(env.DB, id) : null;
  if (!idea) throw notFound();
  return idea;
}

export const getAdminIdea = createServerFn({ method: "GET" })
  .validator(wire<{ id: string }>())
  .handler(async ({ data }): Promise<AdminIdea> => {
    await requireAdmin();
    const idea = await ideaFor(data);
    const [comments, help, feedback, all] = await Promise.all([
      listComments(env.DB, idea.id, true),
      listHelpContacts(env.DB, idea.id),
      listFeedback(env.DB, idea.id),
      listAllIdeas(env.DB),
    ]);
    const targets = all
      .filter((other) => other.id !== idea.id && !other.mergedInto && !other.hidden && other.state.status !== "done")
      .map(({ id, title }) => ({ id, title }));
    return { idea, comments, help, feedback, targets };
  });

/**
 * Saves the status, its details and the official reply together. Whether that
 * is a move, and what the move sends, comes from the transition table.
 */
export const saveIdea = createServerFn({ method: "POST" })
  .validator(wire<{ id: IdeaId; state: StatusDraft; reply: string }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    await requireAdmin();
    const idea = await ideaFor(data);
    if (!isRecord(data)) return fail("Unable to save that. Reload the page and try again.");
    if (idea.mergedInto) return fail("This idea was merged. Change the idea it was merged into instead.");
    const next = parseStatusData(data.state);
    if (!next.ok) return next;
    const reply = parseReply(data.reply);
    if (!reply.ok) return reply;

    const from = idea.state.status;
    const move = planMove(from, next.value.status);
    if (move.kind === "forbidden") return fail(`An idea can't go from ${STATUSES[from].label} to ${STATUSES[next.value.status].label}. Pick one of the statuses in the list.`);
    if (STATUSES[next.value.status].requiresReply && !reply.value) {
      return fail(`Write the official reply first. Members should know why this is "${STATUSES[next.value.status].label}".`);
    }

    const saved = await saveIdeaState(env.DB, idea.id, from, next.value, reply.value, Date.now());
    if (!saved) return fail("This idea changed while you were editing. Reload and try again.");

    if (!idea.hidden && move.kind === "move" && move.email && (next.value.status === "planned" || next.value.status === "done")) {
      const origin = siteOrigin();
      const mail = VOTER_MAILS[move.email]({ title: idea.title, ...next.value }, `${origin}/ideas/${idea.id}`, `${origin}/account`);
      sendToAll(await voterEmails(env.DB, idea.id), mail);
    }
    return ok(null);
  });

export const setHidden = createServerFn({ method: "POST" })
  .validator(wire<{ id: IdeaId; hidden: boolean }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    await requireAdmin();
    const idea = await ideaFor(data);
    await setIdeaHidden(env.DB, idea.id, isRecord(data) && data.hidden === true);
    return ok(null);
  });

export const mergeInto = createServerFn({ method: "POST" })
  .validator(wire<{ id: IdeaId; into: IdeaId }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    await requireAdmin();
    const source = await ideaFor(data);
    const targetId = parseIdeaId(isRecord(data) ? data.into : null);
    const target = targetId ? await getIdea(env.DB, targetId) : null;
    if (!target) return fail("Pick the idea to merge into.");
    if (target.id === source.id) return fail("An idea can't be merged into itself.");
    if (source.mergedInto) return fail("This idea is already merged. Reload the page to see where it went.");
    if (target.mergedInto) return fail("That idea was itself merged. Pick the one it was merged into.");
    if (target.hidden) return fail("That idea is hidden. Show it first, or pick another.");
    // Joins can't be taken back from an idea that has happened.
    if (target.state.status === "done") return fail("That idea has already happened. Pick one that's still open.");
    await mergeIdea(env.DB, source.id, target.id, Date.now());
    return ok(null);
  });

export const hideComment = createServerFn({ method: "POST" })
  .validator(wire<{ commentId: CommentId; hidden: boolean }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    await requireAdmin();
    const id = parseCommentId(isRecord(data) ? data.commentId : null);
    if (!id) return fail("Unable to save that. Reload the page and try again.");
    await setCommentHidden(env.DB, id, isRecord(data) && data.hidden === true);
    return ok(null);
  });
