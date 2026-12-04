// Who is asking: the session cookie, the secrets behind it, and the two
// gates every server function goes through (member, organiser).

import { notFound } from "@tanstack/react-router";
import { deleteCookie, getCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";
import { type User, createSession, deleteSession, emailsOfGithubIds, userBySession } from "./db.server";
import { type Result, type UserId, fail, ok } from "./domain";

const SESSION_COOKIE = "ckl_session";
const SESSION_SECONDS = 30 * 24 * 60 * 60;

/** 32 random bytes. Only its hash is ever stored. */
export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Hashes naming a person across accounts, for the cooldown after a deletion. */
export function identityKeys(who: { email: string | null; githubId: number | null }): Promise<string[]> {
  const raw = [who.email === null ? null : `email:${who.email}`, who.githubId === null ? null : `github:${who.githubId}`];
  return Promise.all(raw.filter((key) => key !== null).map(sha256));
}

/** Cookies are Secure everywhere except a dev server on plain http. */
export function cookieOptions(maxAge: number) {
  const { hostname } = new URL(getRequest().url);
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  return { httpOnly: true, secure: !local, sameSite: "lax", path: "/", maxAge } as const;
}

export function siteOrigin(): string {
  return new URL(getRequest().url).origin;
}

export async function startSession(userId: UserId): Promise<void> {
  const token = randomToken();
  const now = Date.now();
  await createSession(env.DB, await sha256(token), userId, now + SESSION_SECONDS * 1000, now);
  setCookie(SESSION_COOKIE, token, cookieOptions(SESSION_SECONDS));
}

export async function endSession(): Promise<void> {
  const token = getCookie(SESSION_COOKIE);
  if (token) await deleteSession(env.DB, await sha256(token));
  deleteCookie(SESSION_COOKIE, cookieOptions(0));
}

// A page render asks who the viewer is several times; look it up once per request.
const lookups = new WeakMap<Request, Promise<User | null>>();

export function currentUser(): Promise<User | null> {
  const request = getRequest();
  let lookup = lookups.get(request);
  if (!lookup) {
    const token = getCookie(SESSION_COOKIE);
    lookup = token ? sha256(token).then((hash) => userBySession(env.DB, hash, Date.now())) : Promise.resolve(null);
    lookups.set(request, lookup);
  }
  return lookup;
}

/** Someone who can post: signed in, with a display name. */
export type Member = User & { name: string };

export async function requireMember(): Promise<Result<Member>> {
  const user = await currentUser();
  if (!user) return fail("Sign in to do that.");
  const { name } = user;
  if (name === null) return fail("Choose a display name first.");
  return ok({ ...user, name });
}

type Admins = { emails: string[]; githubIds: number[] };

/** ADMINS looks like `email:someone@x.com,github:12345`. Entries that fit neither form are ignored. */
export function parseAdmins(raw: string): Admins {
  const admins: Admins = { emails: [], githubIds: [] };
  for (const entry of raw.split(",")) {
    const [kind, value = ""] = entry.trim().split(":", 2);
    if (kind === "email" && value) admins.emails.push(value.toLowerCase());
    if (kind === "github" && /^\d+$/.test(value)) admins.githubIds.push(Number(value));
  }
  return admins;
}

export function isAdmin(user: User): boolean {
  const admins = parseAdmins(env.ADMINS);
  return (user.email !== null && admins.emails.includes(user.email)) || (user.githubId !== null && admins.githubIds.includes(user.githubId));
}

/** The organiser, or a 404: /admin doesn't exist for anyone else. */
export async function requireAdmin(): Promise<User> {
  const user = await currentUser();
  if (!user || !isAdmin(user)) throw notFound();
  return user;
}

/** Where "a new idea was posted" goes: every organiser we have an address for. */
export async function adminEmails(): Promise<string[]> {
  const admins = parseAdmins(env.ADMINS);
  return [...admins.emails, ...(await emailsOfGithubIds(env.DB, admins.githubIds))];
}

/** The caller's network address, which the sign-in email limit counts by. */
export function requestIp(): string {
  return getRequest().headers.get("CF-Connecting-IP") ?? "local";
}
