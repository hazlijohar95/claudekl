// The four emails the board sends. Each is a few plain lines and one link,
// written once and rendered as both text and HTML.

import { env, waitUntil } from "cloudflare:workers";
import { type VoterEmail, formatEventDate } from "./domain";

type Mail = {
  subject: string;
  lines: string[];
  action: { label: string; url: string };
  /** Small print under the link. */
  note?: string;
};

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

function render(mail: Mail): { subject: string; text: string; html: string } {
  const text = [...mail.lines, `${mail.action.label}: ${mail.action.url}`, ...(mail.note ? [mail.note] : []), "Claude Community Kuala Lumpur"].join(
    "\n\n",
  );
  const paragraph = (line: string, style = "") => `<p style="margin:0 0 16px;${style}">${escapeHtml(line)}</p>`;
  const html = [
    '<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#141413;max-width:520px">',
    ...mail.lines.map((line) => paragraph(line)),
    `<p style="margin:0 0 16px"><a href="${escapeHtml(mail.action.url)}" style="color:#c6613f;font-weight:700">${escapeHtml(mail.action.label)}</a></p>`,
    ...(mail.note ? [paragraph(mail.note, "font-size:13px;color:#6e6b65")] : []),
    paragraph("Claude Community Kuala Lumpur", "font-size:13px;color:#6e6b65"),
    "</div>",
  ].join("");
  return { subject: mail.subject, text, html };
}

/** Sends one email. Never throws: a send that fails is logged and reported as false. */
export async function sendMail(to: string, mail: Mail): Promise<boolean> {
  if (import.meta.env.DEV) console.log(`[dev mail] to=${to} subject=${JSON.stringify(mail.subject)} link=${mail.action.url}`);
  try {
    await env.EMAIL.send({ to, from: { email: env.EMAIL_FROM, name: "Claude Community KL" }, ...render(mail) });
    return true;
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String(error.code) : "unknown";
    console.error(`Email "${mail.subject}" was not sent (${code}): ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

const AT_ONCE = 10;

/**
 * Sends the same email to many people after the response has gone out. Each
 * person gets their own message, so one suppressed or bouncing address can't
 * stop the rest, and nobody sees anyone else's address.
 */
export function sendToAll(recipients: string[], mail: Mail): void {
  const unique = [...new Set(recipients)];
  if (!unique.length) return;
  waitUntil(
    (async () => {
      for (let i = 0; i < unique.length; i += AT_ONCE) {
        await Promise.all(unique.slice(i, i + AT_ONCE).map((to) => sendMail(to, mail)));
      }
    })(),
  );
}

export const signInMail = (link: string): Mail => ({
  subject: "Your sign-in link for Claude Community KL",
  lines: ["Here is your link to sign in to the ideas board. It works once, for the next 15 minutes."],
  action: { label: "Sign in", url: link },
  note: "If you didn't ask for this, you can ignore this email.",
});

export const newIdeaMail = (idea: { title: string; author: string }, url: string): Mail => ({
  subject: `New idea: ${idea.title}`,
  lines: [`${idea.author} shared a new idea on the board:`, idea.title],
  action: { label: "Open the idea", url },
});

type Announced = { title: string; eventDate: string; eventUrl: string | null };

/** What members who joined an idea are told when it moves; keyed by the transition table's `email`. */
export const VOTER_MAILS: Record<VoterEmail, (idea: Announced, ideaUrl: string, accountUrl: string) => Mail> = {
  planned: (idea, ideaUrl, accountUrl) => ({
    subject: `It's happening: ${idea.title}`,
    lines: [`An idea you joined is now planned: ${idea.title}`, `Date: ${formatEventDate(idea.eventDate)}`],
    action: idea.eventUrl ? { label: "RSVP", url: idea.eventUrl } : { label: "See the details", url: ideaUrl },
    note: `You get this because you joined the idea. Turn updates off: ${accountUrl}`,
  }),
  done: (idea, ideaUrl, accountUrl) => ({
    subject: `How was it? ${idea.title}`,
    lines: [`An idea you joined has happened: ${idea.title}`, "Tell the organiser how it went. It takes a minute, and only the organiser reads it."],
    action: { label: "Give feedback", url: `${ideaUrl}#feedback` },
    note: `You get this because you joined the idea. Turn updates off: ${accountUrl}`,
  }),
};
