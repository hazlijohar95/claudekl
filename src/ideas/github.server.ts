// Sign-in with GitHub: where to send the member, and who came back.

import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";
import type { GithubIdentity } from "./db.server";
import { isRecord, parseNext } from "./domain";
import { cookieOptions, randomToken } from "./session.server";

export const githubConfigured = () => Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);

const callbackUrl = (origin: string) => `${origin}/auth/github/callback`;

// Holds the random `state` sent to GitHub, then where to go afterwards. Lax,
// so it comes back on GitHub's redirect; ten minutes is plenty to approve.
const STATE_COOKIE = "ckl_github";
const STATE_SECONDS = 600;

/** Remembers a fresh `state` in a cookie and returns GitHub's approval page for it. */
export function beginGithub(origin: string, next: string): string {
  const state = randomToken();
  setCookie(STATE_COOKIE, `${state}.${next}`, cookieOptions(STATE_SECONDS));
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  url.searchParams.set("redirect_uri", callbackUrl(origin));
  url.searchParams.set("scope", "read:user user:email");
  url.searchParams.set("state", state);
  return url.href;
}

/**
 * Checks that a callback answers the sign-in this browser started: its
 * `state` must match the cookie. Returns where to go next, or null when it
 * doesn't match. The cookie is spent either way.
 */
export function finishGithub(returnedState: string | null): { next: string } | null {
  const cookie = getCookie(STATE_COOKIE) ?? "";
  deleteCookie(STATE_COOKIE, cookieOptions(0));
  const dot = cookie.indexOf(".");
  if (dot < 1 || returnedState !== cookie.slice(0, dot)) return null;
  return { next: parseNext(cookie.slice(dot + 1)) };
}

async function githubJson(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", "User-Agent": "claudekl-ideas", ...init.headers },
  });
  return response.ok ? response.json() : null;
}

/** Trades the callback's code for the member's GitHub identity. Null when GitHub says no. */
export async function fetchIdentity(code: string, origin: string): Promise<GithubIdentity | null> {
  const grant = await githubJson("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: callbackUrl(origin),
    }),
  });
  if (!isRecord(grant) || typeof grant.access_token !== "string") return null;
  const auth = { headers: { Authorization: `Bearer ${grant.access_token}` } };

  const [profile, emails] = await Promise.all([
    githubJson("https://api.github.com/user", auth),
    githubJson("https://api.github.com/user/emails", auth),
  ]);
  return parseIdentity(profile, emails);
}

/**
 * Only an address GitHub marks as both primary and verified counts as the
 * member's: it is the one thing that may link them to an existing account.
 */
export function parseIdentity(profile: unknown, emails: unknown): GithubIdentity | null {
  if (!isRecord(profile) || typeof profile.id !== "number" || typeof profile.login !== "string") return null;
  const primary = Array.isArray(emails)
    ? emails.find((e: unknown) => isRecord(e) && e.primary === true && e.verified === true && typeof e.email === "string")
    : undefined;
  const verifiedEmail = isRecord(primary) && typeof primary.email === "string" ? primary.email.toLowerCase() : null;
  return { id: profile.id, login: profile.login, verifiedEmail };
}
