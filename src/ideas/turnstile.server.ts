import { env } from "cloudflare:workers";
import { isRecord } from "./domain";

/** Asks Cloudflare whether the sign-in form's Turnstile check was really passed. */
export async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
  });
  if (!response.ok) return false;
  const verdict: unknown = await response.json();
  return isRecord(verdict) && verdict.success === true;
}
