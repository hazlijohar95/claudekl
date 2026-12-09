// The ideas board's vocabulary and rules, shared by the server and the pages.
// Nothing here touches the network or the database.

declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export type UserId = Brand<string, "UserId">;
export type IdeaId = Brand<number, "IdeaId">;
export type CommentId = Brand<number, "CommentId">;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const LIMITS = {
  title: 100,
  body: 2000,
  comment: 1000,
  reply: 2000,
  note: 300,
  feedback: 1000,
  name: 40,
  email: 254,
  url: 500,
  ideasPerDay: 5,
  commentsPerDay: 30,
  signInEmailsPerHour: 5,
  /** Per network. High, because a meetup's Wi-Fi or a mobile carrier puts many people behind one address. */
  signInEmailsPerNetworkPerHour: 40,
} as const;

export const CATEGORIES = {
  event: { label: "Event", hint: "A meetup, workshop or session to run" },
  content: { label: "Content", hint: "A guide, talk or resource to make" },
  support: { label: "Support", hint: "Help members could use from the community" },
  other: { label: "Other", hint: "Anything else" },
} as const;
export type Category = keyof typeof CATEGORIES;

export const HELP_KINDS = {
  speak: { label: "Speak", hint: "Give a talk or a demo" },
  host: { label: "Host", hint: "Offer a venue" },
  sponsor: { label: "Sponsor", hint: "Cover food or costs" },
  organise: { label: "Organise", hint: "Help run it" },
} as const;
export type HelpKind = keyof typeof HELP_KINDS;

/** Who hears about a move: everyone who joined the idea and kept updates on. */
export type VoterEmail = "planned" | "done";

/**
 * What each status means, and what an idea must carry to be in it.
 * `requiresReply`: the organiser owes members a public reason.
 */
export const STATUSES = {
  new: { label: "New", requiresReply: false },
  planned: { label: "Planned", requiresReply: false },
  not_now: { label: "Not now", requiresReply: true },
  done: { label: "Done", requiresReply: false },
} as const;
export type IdeaStatus = keyof typeof STATUSES;

/** A status together with the data only that status has. */
export type StatusData =
  | { status: "new" }
  | { status: "not_now" }
  | { status: "planned"; eventDate: string; eventUrl: string | null }
  | { status: "done"; eventDate: string; eventUrl: string | null; recapUrl: string | null };

/**
 * Every allowed move and what it sends. A pair that is absent is not allowed.
 * Saving new details on the status an idea already has is an edit, not a move,
 * and sends nothing (planMove).
 */
export const TRANSITIONS: { readonly [From in IdeaStatus]: { readonly [To in IdeaStatus]?: { email: VoterEmail | null } } } = {
  new: { planned: { email: "planned" }, not_now: { email: null } },
  planned: { done: { email: "done" }, not_now: { email: null }, new: { email: null } },
  not_now: { new: { email: null }, planned: { email: "planned" } },
  done: { planned: { email: "planned" } },
};

export type Move = { kind: "edit" } | { kind: "move"; email: VoterEmail | null } | { kind: "forbidden" };

export function planMove(from: IdeaStatus, to: IdeaStatus): Move {
  if (from === to) return { kind: "edit" };
  const move = TRANSITIONS[from][to];
  return move ? { kind: "move", email: move.email } : { kind: "forbidden" };
}

/** The statuses an idea in `from` can be saved as: itself, then its moves. */
export function statusChoices(from: IdeaStatus): IdeaStatus[] {
  return [from, ...STATUS_KEYS.filter((to) => TRANSITIONS[from][to] !== undefined)];
}

/** The board's tabs. "Open" is what a member can still add their name to. */
export const BOARD_VIEWS = {
  open: { label: "Open", statuses: ["new", "planned"], sort: "popular" },
  planned: { label: "Planned", statuses: ["planned"], sort: "soonest" },
  done: { label: "Done", statuses: ["done"], sort: "latest" },
  not_now: { label: "Not now", statuses: ["not_now"], sort: "latest" },
} as const satisfies Record<string, { label: string; statuses: readonly IdeaStatus[]; sort: "popular" | "soonest" | "latest" }>;
export type BoardView = keyof typeof BOARD_VIEWS;

const keysOf = <K extends string>(registry: Record<K, unknown>): K[] => Object.keys(registry).filter((k): k is K => k in registry);
export const CATEGORY_KEYS = keysOf(CATEGORIES);
export const HELP_KEYS = keysOf(HELP_KINDS);
export const STATUS_KEYS = keysOf(STATUSES);
export const VIEW_KEYS = keysOf(BOARD_VIEWS);

const member = <K extends string>(keys: readonly K[], raw: unknown): K | null => keys.find((k) => k === raw) ?? null;
export const asCategory = (raw: unknown) => member(CATEGORY_KEYS, raw);
export const asHelpKind = (raw: unknown) => member(HELP_KEYS, raw);
export const asStatus = (raw: unknown) => member(STATUS_KEYS, raw);
export const asBoardView = (raw: unknown) => member(VIEW_KEYS, raw);

// ---------- parsing what people type ----------

export function isRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}

/** Trimmed text within a length. `lines: false` also folds line breaks, for anything that ends up in an email subject. */
function text(raw: unknown, what: string, max: number, opts: { optional?: boolean; lines?: boolean } = {}): Result<string> {
  if (typeof raw !== "string") return fail(`${what} is missing. Add it and try again.`);
  const value = (opts.lines === false ? raw.replace(/\s+/g, " ") : raw.replace(/\r\n?/g, "\n")).trim();
  if (!value && !opts.optional) return fail(`${what} can't be empty.`);
  if (value.length > max) return fail(`${what} is too long (${max} characters at most).`);
  return ok(value);
}

/** An https link, or null when left blank. */
function link(raw: unknown, what: string): Result<string | null> {
  const value = text(raw ?? "", what, LIMITS.url, { optional: true, lines: false });
  if (!value.ok || !value.value) return value.ok ? ok(null) : value;
  if (!URL.canParse(value.value) || new URL(value.value).protocol !== "https:") {
    return fail(`${what} must be a link starting with https://`);
  }
  return ok(value.value);
}

function date(raw: unknown): Result<string> {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00Z`))) {
    return fail("Pick the event date.");
  }
  return ok(raw);
}

export function parseIdeaId(raw: unknown): IdeaId | null {
  const n = typeof raw === "string" && /^\d{1,15}$/.test(raw) ? Number(raw) : raw;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? (n as IdeaId) : null;
}

export function parseCommentId(raw: unknown): CommentId | null {
  return typeof raw === "number" && Number.isSafeInteger(raw) && raw > 0 ? (raw as CommentId) : null;
}

export const parseName = (raw: unknown) => text(raw, "Your name", LIMITS.name, { lines: false });
export const parseCommentBody = (raw: unknown) => text(raw, "Your comment", LIMITS.comment);
export const parseReply = (raw: unknown) => text(raw, "The reply", LIMITS.reply, { optional: true });

export function parseEmail(raw: unknown): Result<string> {
  const value = text(raw, "Your email", LIMITS.email, { lines: false });
  if (!value.ok) return value;
  const email = value.value.toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? ok(email) : fail("Enter an email address like you@example.com.");
}

export type NewIdea = { title: string; body: string; category: Category };

export function parseNewIdea(raw: unknown): Result<NewIdea> {
  if (!isRecord(raw)) return fail("Unable to save that. Reload the page and try again.");
  const title = text(raw.title, "The title", LIMITS.title, { lines: false });
  if (!title.ok) return title;
  const body = text(raw.body, "The description", LIMITS.body);
  if (!body.ok) return body;
  const category = asCategory(raw.category);
  if (!category) return fail("Pick a category.");
  return ok({ title: title.value, body: body.value, category });
}

export type HelpOffer = { kinds: HelpKind[]; note: string };

export function parseHelpOffer(raw: unknown): Result<HelpOffer> {
  if (!isRecord(raw) || !Array.isArray(raw.kinds)) return fail("Unable to save that. Reload the page and try again.");
  const sent: unknown[] = raw.kinds;
  const kinds = HELP_KEYS.filter((k) => sent.includes(k));
  const note = text(raw.note ?? "", "Your note", LIMITS.note, { optional: true });
  if (!note.ok) return note;
  return ok({ kinds, note: kinds.length ? note.value : "" });
}

export type Feedback = { rating: number; body: string };

export function parseFeedback(raw: unknown): Result<Feedback> {
  if (!isRecord(raw)) return fail("Unable to save that. Reload the page and try again.");
  const rating = raw.rating;
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Pick a rating from 1 to 5.");
  const body = text(raw.body ?? "", "Your feedback", LIMITS.feedback, { optional: true });
  if (!body.ok) return body;
  return ok({ rating, body: body.value });
}

/** What the admin form sends for a status: loose strings, parsed into StatusData. */
export type StatusDraft = { status: IdeaStatus; eventDate: string; eventUrl: string; recapUrl: string };

export function parseStatusData(raw: unknown): Result<StatusData> {
  if (!isRecord(raw)) return fail("Unable to save that. Reload the page and try again.");
  const status = asStatus(raw.status);
  if (!status) return fail("Pick a status.");
  if (status === "new" || status === "not_now") return ok({ status });
  const eventDate = date(raw.eventDate);
  if (!eventDate.ok) return eventDate;
  const eventUrl = link(raw.eventUrl, "The event link");
  if (!eventUrl.ok) return eventUrl;
  if (status === "planned") return ok({ status, eventDate: eventDate.value, eventUrl: eventUrl.value });
  const recapUrl = link(raw.recapUrl, "The recap link");
  if (!recapUrl.ok) return recapUrl;
  return ok({ status, eventDate: eventDate.value, eventUrl: eventUrl.value, recapUrl: recapUrl.value });
}

/**
 * Where to go after signing in: a path on this site and nothing else, so a
 * crafted sign-in link can't bounce someone to another site.
 */
export function parseNext(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || /[\\\s]/.test(raw)) return "/ideas";
  return raw;
}

// ---------- showing things ----------

const DAY = new Intl.DateTimeFormat("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });
const EVENT_DAY = new Intl.DateTimeFormat("en-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A moment as a Kuala Lumpur calendar day, the same on the server and in any browser. */
export const formatDay = (ms: number) => DAY.format(ms);
/** An event date (YYYY-MM-DD) with its weekday. */
export const formatEventDate = (ymd: string) => EVENT_DAY.format(Date.parse(`${ymd}T00:00:00Z`));
const MONTH = new Intl.DateTimeFormat("en-MY", { month: "short", timeZone: "UTC" });
/** An event date (YYYY-MM-DD) split for a calendar tile. */
export function eventDateParts(ymd: string): { day: number; month: string; year: string } {
  const at = Date.parse(`${ymd}T00:00:00Z`);
  return { day: new Date(at).getUTCDate(), month: MONTH.format(at), year: ymd.slice(0, 4) };
}
export const DELETED_MEMBER = "Deleted member";

/**
 * The network an address belongs to, for counting sign-in emails. An IPv6
 * user can rotate through their whole /64 at will, so the /64 is the unit.
 */
export function networkOf(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const groups = ip.includes("::") ? [...front, ...Array<string>(8 - front.length - back.length).fill("0"), ...back] : front;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}
