// Signing in and out, and the member's own account.

import { createServerFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { consumeLoginToken, deleteUser, issueLoginToken, renameUser, saveAccount as saveAccountRow, userByVerifiedEmail } from "./db.server";
import { type Result, fail, isRecord, networkOf, ok, parseEmail, parseName, parseNext } from "./domain";
import { sendMail, signInMail } from "./email.server";
import { githubConfigured } from "./github.server";
import { currentUser, endSession, identityKeys, isAdmin, randomToken, requestIp, sha256, siteOrigin, startSession } from "./session.server";
import { verifyTurnstile } from "./turnstile.server";
import { wire } from "./wire";

const LINK_MS = 15 * 60 * 1000;

/** What every page may know about the person looking at it. */
export type Viewer = { name: string | null; isAdmin: boolean };

export const getViewer = createServerFn({ method: "GET" }).handler(async (): Promise<Viewer | null> => {
  const user = await currentUser();
  return user ? { name: user.name, isAdmin: isAdmin(user) } : null;
});

export const getSignInOptions = createServerFn({ method: "GET" }).handler(() => ({
  turnstileSiteKey: env.TURNSTILE_SITE_KEY,
  github: githubConfigured(),
}));

export const requestSignInLink = createServerFn({ method: "POST" })
  .validator(wire<{ email: string; turnstile: string; next: string }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    if (!isRecord(data)) return fail("Unable to send that. Reload the page and try again.");
    const email = parseEmail(data.email);
    if (!email.ok) return email;
    const ip = requestIp();
    if (typeof data.turnstile !== "string" || !(await verifyTurnstile(data.turnstile, ip))) {
      return fail("We couldn't check that you're human. Reload the page and try again.");
    }

    const token = randomToken();
    const now = Date.now();
    const issued = await issueLoginToken(
      env.DB,
      { tokenHash: await sha256(token), email: email.value, ipHash: await sha256(networkOf(ip)), expiresAt: now + LINK_MS },
      now,
    );
    if (!issued) return fail("Too many sign-in emails for now. Try again in an hour.");

    // The token rides in the fragment, which browsers never send: it stays out of request logs.
    const link = `${siteOrigin()}/signin/confirm?next=${encodeURIComponent(parseNext(data.next))}#${token}`;
    const sent = await sendMail(email.value, signInMail(link));
    return sent ? ok(null) : fail("We couldn't send the email. Try again in a few minutes.");
  });

const COOLDOWN = "This account was deleted in the last 24 hours. You can sign in again once 24 hours have passed.";

export const confirmSignIn = createServerFn({ method: "POST" })
  .validator(wire<{ token: string }>())
  .handler(async ({ data }): Promise<Result<{ named: boolean }>> => {
    const token = isRecord(data) && typeof data.token === "string" ? data.token : "";
    const now = Date.now();
    const email = token ? await consumeLoginToken(env.DB, await sha256(token), now) : null;
    if (!email) return fail("This link has expired or was already used. Ask for a new one.");
    const [emailKey = ""] = await identityKeys({ email, githubId: null });
    const user = await userByVerifiedEmail(env.DB, email, emailKey, now);
    if (!user) return fail(COOLDOWN);
    await startSession(user.id);
    return ok({ named: user.name !== null });
  });

export const saveDisplayName = createServerFn({ method: "POST" })
  .validator(wire<{ name: string }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    const user = await currentUser();
    if (!user) return fail("Sign in to do that.");
    const name = parseName(isRecord(data) ? data.name : null);
    if (!name.ok) return name;
    await renameUser(env.DB, user.id, name.value);
    return ok(null);
  });

export const signOut = createServerFn({ method: "POST" }).handler(async (): Promise<Result<null>> => {
  await endSession();
  return ok(null);
});

/** The member's own details. Their email goes to them and nobody else. */
export type Account = { name: string; email: string | null; githubLogin: string | null; notify: boolean };

export const getAccount = createServerFn({ method: "GET" }).handler(async (): Promise<Account | null> => {
  const user = await currentUser();
  if (!user) return null;
  return { name: user.name ?? "", email: user.email, githubLogin: user.githubLogin, notify: user.notify };
});

export const saveAccount = createServerFn({ method: "POST" })
  .validator(wire<{ name: string; notify: boolean }>())
  .handler(async ({ data }): Promise<Result<null>> => {
    const user = await currentUser();
    if (!user) return fail("Sign in to do that.");
    if (!isRecord(data)) return fail("Unable to save that. Reload the page and try again.");
    const name = parseName(data.name);
    if (!name.ok) return name;
    await saveAccountRow(env.DB, user.id, name.value, data.notify === true);
    return ok(null);
  });

export const deleteAccount = createServerFn({ method: "POST" }).handler(async (): Promise<Result<null>> => {
  const user = await currentUser();
  if (!user) return fail("Sign in to do that.");
  await deleteUser(env.DB, user, await identityKeys(user), Date.now());
  await endSession();
  return ok(null);
});
