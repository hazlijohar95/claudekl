// Every query the ideas board runs. Rows are parsed here, on the way out of
// D1, so the rest of the code only ever sees the types below.

import {
  BOARD_VIEWS,
  type BoardView,
  type Category,
  type CommentId,
  type Feedback,
  HELP_KEYS,
  type HelpKind,
  type HelpOffer,
  type IdeaId,
  type IdeaStatus,
  LIMITS,
  type NewIdea,
  type StatusData,
  type UserId,
  asCategory,
  asHelpKind,
  asStatus,
} from "./domain";

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

// ---------- reading rows ----------

type Row = Record<string, unknown>;
type Is<T> = (v: unknown) => v is T;

const isText: Is<string> = (v): v is string => typeof v === "string";
const isInt: Is<number> = (v): v is number => typeof v === "number" && Number.isInteger(v);
const orNull =
  <T>(is: Is<T>): Is<T | null> =>
  (v): v is T | null =>
    v === null || is(v);

function col<T>(row: Row, key: string, is: Is<T>): T {
  const v = row[key];
  if (!is(v)) throw new Error(`Unexpected value in column "${key}"`);
  return v;
}

function known<T>(value: T | null, key: string): T {
  if (value === null) throw new Error(`Unknown value in column "${key}"`);
  return value;
}

const flag = (row: Row, key: string) => col(row, key, isInt) !== 0;

// ---------- members ----------

export type User = {
  id: UserId;
  /** Null until they pick a display name on first sign-in. */
  name: string | null;
  email: string | null;
  githubId: number | null;
  githubLogin: string | null;
  notify: boolean;
};

function parseUser(row: Row): User {
  return {
    id: col(row, "id", isText) as UserId,
    name: col(row, "name", orNull(isText)),
    // An address that was never verified is not theirs yet, so it isn't used.
    email: flag(row, "email_verified") ? col(row, "email", orNull(isText)) : null,
    githubId: col(row, "github_id", orNull(isInt)),
    githubLogin: col(row, "github_login", orNull(isText)),
    notify: flag(row, "notify"),
  };
}

export async function userBySession(db: D1Database, tokenHash: string, now: number): Promise<User | null> {
  const row = await db
    .prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?")
    .bind(tokenHash, now)
    .first();
  return row ? parseUser(row) : null;
}

/**
 * The account for an address its owner just proved they can read; created on
 * first use. Null while that address is cooling down after a deletion.
 */
export async function userByVerifiedEmail(db: D1Database, email: string, emailKey: string, now: number): Promise<User | null> {
  const existing = await db.prepare("UPDATE users SET email_verified = 1 WHERE email = ? RETURNING *").bind(email).first();
  if (existing) return parseUser(existing);
  if (await coolingDown(db, [emailKey], now)) return null;
  const row = await db
    .prepare(
      `INSERT INTO users (id, email, email_verified, created_at) VALUES (?, ?, 1, ?)
       ON CONFLICT (email) DO UPDATE SET email_verified = 1 RETURNING *`,
    )
    .bind(crypto.randomUUID(), email, now)
    .first();
  return parseUser(known(row, "users"));
}

export type GithubIdentity = {
  id: number;
  login: string;
  /** The address GitHub reports as both primary and verified, if there is one. */
  verifiedEmail: string | null;
};

/**
 * The account for a GitHub sign-in.
 *  1. Someone who signed in with this GitHub account before: that account.
 *  2. Otherwise an email account with the same verified primary address: link it.
 *  3. Otherwise a new account. It takes the address only if no one has it.
 * An existing account's email is never rewritten. Null instead of step 3
 * while this GitHub account or address is cooling down after a deletion.
 */
export async function userByGithub(db: D1Database, who: GithubIdentity, keys: string[], now: number): Promise<User | null> {
  const returning = await db
    .prepare("UPDATE users SET github_login = ?2 WHERE github_id = ?1 RETURNING *")
    .bind(who.id, who.login)
    .first();
  if (returning) return parseUser(returning);

  if (who.verifiedEmail) {
    const linked = await db
      .prepare(
        `UPDATE users SET github_id = ?1, github_login = ?2
         WHERE email = ?3 AND email_verified = 1 AND github_id IS NULL RETURNING *`,
      )
      .bind(who.id, who.login, who.verifiedEmail)
      .first();
    if (linked) return parseUser(linked);
  }
  if (await coolingDown(db, keys, now)) return null;

  const created = await db
    .prepare(
      `INSERT INTO users (id, email, email_verified, github_id, github_login, created_at)
       SELECT ?1, free.email, free.email IS NOT NULL, ?3, ?4, ?5
       FROM (SELECT CASE WHEN EXISTS (SELECT 1 FROM users WHERE email = ?2) THEN NULL ELSE ?2 END AS email) free
       WHERE true
       ON CONFLICT (github_id) DO UPDATE SET github_login = excluded.github_login RETURNING *`,
    )
    .bind(crypto.randomUUID(), who.verifiedEmail, who.id, who.login, now)
    .first();
  return parseUser(known(created, "users"));
}

export async function renameUser(db: D1Database, id: UserId, name: string): Promise<void> {
  await db.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name, id).run();
}

export async function saveAccount(db: D1Database, id: UserId, name: string, notify: boolean): Promise<void> {
  await db.prepare("UPDATE users SET name = ?, notify = ? WHERE id = ?").bind(name, notify ? 1 : 0, id).run();
}

/**
 * Removes the member and, through the foreign keys, their sessions, joins,
 * help offers and feedback. Their ideas and comments stay, with no author.
 * `identityKeys` start the day-long cooldown (migrations/0002).
 */
export async function deleteUser(db: D1Database, user: User, identityKeys: string[], now: number): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM deleted_identities WHERE until < ?").bind(now),
    ...identityKeys.map((key) =>
      db.prepare("INSERT OR REPLACE INTO deleted_identities (key_hash, until) VALUES (?, ?)").bind(key, now + DAY_MS),
    ),
    db.prepare("DELETE FROM login_tokens WHERE email = ?").bind(user.email ?? ""),
    db.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
  ]);
}

/** The addresses of members signed in with one of these GitHub accounts. */
export async function emailsOfGithubIds(db: D1Database, githubIds: number[]): Promise<string[]> {
  if (!githubIds.length) return [];
  const { results } = await db
    .prepare(
      `SELECT email FROM users WHERE email IS NOT NULL AND email_verified = 1
       AND github_id IN (${githubIds.map(() => "?").join(", ")})`,
    )
    .bind(...githubIds)
    .all();
  return results.map((row) => col(row, "email", isText));
}

// ---------- sessions and sign-in links ----------

export async function createSession(db: D1Database, tokenHash: string, userId: UserId, expiresAt: number, now: number): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").bind(tokenHash, userId, expiresAt),
  ]);
}

export async function deleteSession(db: D1Database, tokenHash: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
}

async function coolingDown(db: D1Database, keys: string[], now: number): Promise<boolean> {
  if (keys.length === 0) return false;
  const row = await db
    .prepare(`SELECT 1 FROM deleted_identities WHERE until > ? AND key_hash IN (${keys.map(() => "?").join(", ")})`)
    .bind(now, ...keys)
    .first();
  return row !== null;
}

/** Stores a sign-in link, unless this address or this network has asked for too many in the last hour. */
export async function issueLoginToken(
  db: D1Database,
  link: { tokenHash: string; email: string; ipHash: string; expiresAt: number },
  now: number,
): Promise<boolean> {
  const [, issued] = await db.batch([
    db.prepare("DELETE FROM login_tokens WHERE created_at < ?").bind(now - DAY_MS),
    db
      .prepare(
        `INSERT INTO login_tokens (token_hash, email, expires_at, created_at, ip_hash)
         SELECT ?1, ?2, ?3, ?4, ?5
         WHERE (SELECT COUNT(*) FROM login_tokens WHERE email = ?2 AND created_at > ?6) < ?7
           AND (SELECT COUNT(*) FROM login_tokens WHERE ip_hash = ?5 AND created_at > ?6) < ?8
         RETURNING token_hash`,
      )
      .bind(link.tokenHash, link.email, link.expiresAt, now, link.ipHash, now - HOUR_MS, LIMITS.signInEmailsPerHour, LIMITS.signInEmailsPerNetworkPerHour),
  ]);
  return (issued?.results.length ?? 0) > 0;
}

/** Spends a sign-in link and returns its address. A link works once, and only before it expires. */
export async function consumeLoginToken(db: D1Database, tokenHash: string, now: number): Promise<string | null> {
  const row = await db
    .prepare("UPDATE login_tokens SET used_at = ?2 WHERE token_hash = ?1 AND used_at IS NULL AND expires_at > ?2 RETURNING email")
    .bind(tokenHash, now)
    .first();
  return row ? col(row, "email", isText) : null;
}

// ---------- ideas ----------

export type IdeaSummary = {
  id: IdeaId;
  title: string;
  category: Category;
  state: StatusData;
  /** Null once the author has deleted their account. */
  author: string | null;
  createdAt: number;
  joins: number;
  comments: number;
  helpers: number;
  hidden: boolean;
  mergedInto: IdeaId | null;
};

export type IdeaDetail = IdeaSummary & {
  body: string;
  officialReply: { text: string; at: number } | null;
  mergedIntoTitle: string | null;
};

const IDEA_SELECT = `
  SELECT i.*, u.name AS author, CASE WHEN t.hidden = 0 THEN t.title END AS merged_into_title,
    (SELECT COUNT(*) FROM votes v WHERE v.idea_id = i.id) AS joins,
    (SELECT COUNT(*) FROM comments c WHERE c.idea_id = i.id AND c.hidden = 0) AS comments,
    (SELECT COUNT(DISTINCT h.user_id) FROM help_offers h WHERE h.idea_id = i.id) AS helpers
  FROM ideas i
  LEFT JOIN users u ON u.id = i.user_id
  LEFT JOIN ideas t ON t.id = i.merged_into`;

function parseState(row: Row): StatusData {
  const status = known(asStatus(row.status), "status");
  if (status === "new" || status === "not_now") return { status };
  const eventDate = col(row, "event_date", isText);
  const eventUrl = col(row, "event_url", orNull(isText));
  if (status === "planned") return { status, eventDate, eventUrl };
  return { status, eventDate, eventUrl, recapUrl: col(row, "recap_url", orNull(isText)) };
}

function parseSummary(row: Row): IdeaSummary {
  return {
    id: col(row, "id", isInt) as IdeaId,
    title: col(row, "title", isText),
    category: known(asCategory(row.category), "category"),
    state: parseState(row),
    author: col(row, "author", orNull(isText)),
    createdAt: col(row, "created_at", isInt),
    joins: col(row, "joins", isInt),
    comments: col(row, "comments", isInt),
    helpers: col(row, "helpers", isInt),
    hidden: flag(row, "hidden"),
    mergedInto: col(row, "merged_into", orNull(isInt)) as IdeaId | null,
  };
}

function parseDetail(row: Row): IdeaDetail {
  const reply = col(row, "official_reply", isText);
  return {
    ...parseSummary(row),
    body: col(row, "body", isText),
    officialReply: reply ? { text: reply, at: col(row, "replied_at", orNull(isInt)) ?? col(row, "updated_at", isInt) } : null,
    mergedIntoTitle: col(row, "merged_into_title", orNull(isText)),
  };
}

const ORDER: Record<(typeof BOARD_VIEWS)[BoardView]["sort"], string> = {
  popular: "joins DESC, i.created_at DESC",
  soonest: "i.event_date ASC, joins DESC",
  latest: "COALESCE(i.event_date, '') DESC, i.updated_at DESC",
};

/** What the public board shows: nothing hidden, nothing merged away. */
export async function listIdeas(db: D1Database, view: BoardView, category: Category | null): Promise<IdeaSummary[]> {
  const { statuses, sort } = BOARD_VIEWS[view];
  const { results } = await db
    .prepare(
      `${IDEA_SELECT}
       WHERE i.hidden = 0 AND i.merged_into IS NULL
         AND i.status IN (${statuses.map((_, n) => `?${n + 2}`).join(", ")})
         AND (?1 IS NULL OR i.category = ?1)
       ORDER BY ${ORDER[sort]} LIMIT 200`,
    )
    .bind(category, ...statuses)
    .all();
  return results.map(parseSummary);
}

/** Everything, for the organiser: hidden and merged ideas included. */
export async function listAllIdeas(db: D1Database): Promise<IdeaSummary[]> {
  const { results } = await db.prepare(`${IDEA_SELECT} ORDER BY i.created_at DESC`).all();
  return results.map(parseSummary);
}

/** One idea, whatever its visibility. The caller decides who may see it. */
export async function getIdea(db: D1Database, id: IdeaId): Promise<IdeaDetail | null> {
  const row = await db.prepare(`${IDEA_SELECT} WHERE i.id = ?`).bind(id).first();
  return row ? parseDetail(row) : null;
}

/** Posts an idea, or returns null when the member has reached today's limit. */
export async function createIdea(db: D1Database, userId: UserId, idea: NewIdea, now: number): Promise<IdeaId | null> {
  const row = await db
    .prepare(
      `INSERT INTO ideas (user_id, title, body, category, created_at, updated_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?5
       WHERE (SELECT COUNT(*) FROM ideas WHERE user_id = ?1 AND created_at > ?6) < ?7
       RETURNING id`,
    )
    .bind(userId, idea.title, idea.body, idea.category, now, now - DAY_MS, LIMITS.ideasPerDay)
    .first();
  return row ? (col(row, "id", isInt) as IdeaId) : null;
}

// ---------- joining, helping, talking ----------

export async function setVote(db: D1Database, ideaId: IdeaId, userId: UserId, joined: boolean): Promise<void> {
  const sql = joined ? "INSERT OR IGNORE INTO votes (idea_id, user_id) VALUES (?, ?)" : "DELETE FROM votes WHERE idea_id = ? AND user_id = ?";
  await db.prepare(sql).bind(ideaId, userId).run();
}

/** Replaces the member's whole offer for this idea; no kinds means no offer. */
export async function setHelpOffer(db: D1Database, ideaId: IdeaId, userId: UserId, offer: HelpOffer, now: number): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM help_offers WHERE idea_id = ? AND user_id = ?").bind(ideaId, userId),
    ...offer.kinds.map((kind) =>
      db
        .prepare("INSERT INTO help_offers (idea_id, user_id, kind, note, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(ideaId, userId, kind, offer.note, now),
    ),
  ]);
}

export async function helpCounts(db: D1Database, ideaId: IdeaId): Promise<Record<HelpKind, number>> {
  const { results } = await db.prepare("SELECT kind, COUNT(*) AS n FROM help_offers WHERE idea_id = ? GROUP BY kind").bind(ideaId).all();
  const counts: Record<HelpKind, number> = { speak: 0, host: 0, sponsor: 0, organise: 0 };
  for (const row of results) counts[known(asHelpKind(row.kind), "kind")] = col(row, "n", isInt);
  return counts;
}

export type Comment = {
  id: CommentId;
  /** Null once the author has deleted their account. */
  author: string | null;
  body: string;
  createdAt: number;
  hidden: boolean;
};

export async function listComments(db: D1Database, ideaId: IdeaId, includeHidden: boolean): Promise<Comment[]> {
  const { results } = await db
    .prepare(
      `SELECT c.id, c.body, c.created_at, c.hidden, u.name AS author
       FROM comments c LEFT JOIN users u ON u.id = c.user_id
       WHERE c.idea_id = ?1 AND (?2 OR c.hidden = 0) ORDER BY c.created_at, c.id`,
    )
    .bind(ideaId, includeHidden ? 1 : 0)
    .all();
  return results.map((row) => ({
    id: col(row, "id", isInt) as CommentId,
    author: col(row, "author", orNull(isText)),
    body: col(row, "body", isText),
    createdAt: col(row, "created_at", isInt),
    hidden: flag(row, "hidden"),
  }));
}

/** Adds a comment, or returns false when the member has reached today's limit. */
export async function addComment(db: D1Database, ideaId: IdeaId, userId: UserId, body: string, now: number): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO comments (idea_id, user_id, body, created_at)
       SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM comments WHERE user_id = ?2 AND created_at > ?5) < ?6
       RETURNING id`,
    )
    .bind(ideaId, userId, body, now, now - DAY_MS, LIMITS.commentsPerDay)
    .first();
  return row !== null;
}

export async function saveFeedback(db: D1Database, ideaId: IdeaId, userId: UserId, feedback: Feedback, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO feedback (idea_id, user_id, rating, body, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (idea_id, user_id) DO UPDATE SET rating = excluded.rating, body = excluded.body, created_at = excluded.created_at`,
    )
    .bind(ideaId, userId, feedback.rating, feedback.body, now)
    .run();
}

/** What the signed-in member has done on one idea. */
export type Standing = { joined: boolean; help: HelpOffer; feedback: Feedback | null };

export async function standingOf(db: D1Database, ideaId: IdeaId, userId: UserId): Promise<Standing> {
  const [vote, offers, feedback] = await db.batch([
    db.prepare("SELECT 1 AS joined FROM votes WHERE idea_id = ? AND user_id = ?").bind(ideaId, userId),
    db.prepare("SELECT kind, note FROM help_offers WHERE idea_id = ? AND user_id = ?").bind(ideaId, userId),
    db.prepare("SELECT rating, body FROM feedback WHERE idea_id = ? AND user_id = ?").bind(ideaId, userId),
  ]);
  const offered = (offers?.results ?? []).filter(isRow);
  const kinds = offered.map((row) => known(asHelpKind(row.kind), "kind"));
  const given = (feedback?.results ?? []).find(isRow);
  return {
    joined: (vote?.results.length ?? 0) > 0,
    help: { kinds: HELP_KEYS.filter((k) => kinds.includes(k)), note: offered[0] ? col(offered[0], "note", isText) : "" },
    feedback: given ? { rating: col(given, "rating", isInt), body: col(given, "body", isText) } : null,
  };
}

const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null;

/** Addresses to tell about a move: members who joined, kept updates on, and have an address. */
export async function voterEmails(db: D1Database, ideaId: IdeaId): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT u.email FROM votes v JOIN users u ON u.id = v.user_id
       WHERE v.idea_id = ? AND u.notify = 1 AND u.email IS NOT NULL AND u.email_verified = 1`,
    )
    .bind(ideaId)
    .all();
  return results.map((row) => col(row, "email", isText));
}

// ---------- the organiser's side ----------

/**
 * Saves a status, its details and the official reply, but only if the idea is
 * still in `from`. False means someone moved it first (or the form was sent
 * twice), so the caller must not announce anything.
 */
export async function saveIdeaState(db: D1Database, id: IdeaId, from: IdeaStatus, next: StatusData, reply: string, now: number): Promise<boolean> {
  const eventDate = "eventDate" in next ? next.eventDate : null;
  const eventUrl = "eventUrl" in next ? next.eventUrl : null;
  const recapUrl = "recapUrl" in next ? next.recapUrl : null;
  const row = await db
    .prepare(
      `UPDATE ideas SET status = ?3, event_date = ?4, event_url = ?5, recap_url = ?6,
         replied_at = CASE WHEN ?7 = '' THEN NULL WHEN official_reply = ?7 THEN replied_at ELSE ?8 END,
         official_reply = ?7, updated_at = ?8
       WHERE id = ?1 AND status = ?2 RETURNING id`,
    )
    .bind(id, from, next.status, eventDate, eventUrl, recapUrl, reply, now)
    .first();
  return row !== null;
}

export async function setIdeaHidden(db: D1Database, id: IdeaId, hidden: boolean): Promise<void> {
  await db.prepare("UPDATE ideas SET hidden = ? WHERE id = ?").bind(hidden ? 1 : 0, id).run();
}

export async function setCommentHidden(db: D1Database, id: CommentId, hidden: boolean): Promise<void> {
  await db.prepare("UPDATE comments SET hidden = ? WHERE id = ?").bind(hidden ? 1 : 0, id).run();
}

/**
 * Folds `source` into `target`: joins and help offers move across (a member in
 * both is counted once), and the source, with anything merged into it earlier,
 * points at the target. Comments stay where they were written.
 */
export async function mergeIdea(db: D1Database, source: IdeaId, target: IdeaId, now: number): Promise<void> {
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO votes (idea_id, user_id) SELECT ?2, user_id FROM votes WHERE idea_id = ?1").bind(source, target),
    db.prepare("DELETE FROM votes WHERE idea_id = ?").bind(source),
    db
      .prepare(
        `INSERT OR IGNORE INTO help_offers (idea_id, user_id, kind, note, created_at)
         SELECT ?2, user_id, kind, note, created_at FROM help_offers WHERE idea_id = ?1`,
      )
      .bind(source, target),
    db.prepare("DELETE FROM help_offers WHERE idea_id = ?").bind(source),
    db.prepare("UPDATE ideas SET merged_into = ?2, updated_at = ?3 WHERE id = ?1 OR merged_into = ?1").bind(source, target, now),
  ]);
}

/** A help offer with the member's contact details. Organiser only. */
export type HelpContact = { name: string | null; email: string | null; githubLogin: string | null; kind: HelpKind; note: string };

export async function listHelpContacts(db: D1Database, ideaId: IdeaId): Promise<HelpContact[]> {
  const { results } = await db
    .prepare(
      `SELECT h.kind, h.note, u.name, u.email, u.github_login
       FROM help_offers h JOIN users u ON u.id = h.user_id WHERE h.idea_id = ? ORDER BY h.kind, h.created_at`,
    )
    .bind(ideaId)
    .all();
  return results.map((row) => ({
    name: col(row, "name", orNull(isText)),
    email: col(row, "email", orNull(isText)),
    githubLogin: col(row, "github_login", orNull(isText)),
    kind: known(asHelpKind(row.kind), "kind"),
    note: col(row, "note", isText),
  }));
}

/** Post-event feedback with who gave it. Organiser only. */
export type FeedbackEntry = Feedback & { name: string | null; createdAt: number };

export async function listFeedback(db: D1Database, ideaId: IdeaId): Promise<FeedbackEntry[]> {
  const { results } = await db
    .prepare(
      `SELECT f.rating, f.body, f.created_at, u.name
       FROM feedback f JOIN users u ON u.id = f.user_id WHERE f.idea_id = ? ORDER BY f.created_at DESC`,
    )
    .bind(ideaId)
    .all();
  return results.map((row) => ({
    rating: col(row, "rating", isInt),
    body: col(row, "body", isText),
    createdAt: col(row, "created_at", isInt),
    name: col(row, "name", orNull(isText)),
  }));
}
