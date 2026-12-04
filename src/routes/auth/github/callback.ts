import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { userByGithub } from "../../../ideas/db.server";
import { fetchIdentity, finishGithub } from "../../../ideas/github.server";
import { identityKeys, startSession } from "../../../ideas/session.server";

const redirectTo = (location: string) => new Response(null, { status: 302, headers: { Location: location } });

/** Where GitHub sends the member back. Anything that doesn't check out returns them to the sign-in page. */
export const Route = createFileRoute("/auth/github/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const started = finishGithub(url.searchParams.get("state"));
        const code = url.searchParams.get("code");
        const identity = started && code ? await fetchIdentity(code, url.origin) : null;
        if (!started || !identity) return redirectTo("/signin?problem=github");

        const keys = await identityKeys({ email: identity.verifiedEmail, githubId: identity.id });
        const user = await userByGithub(env.DB, identity, keys, Date.now());
        if (!user) return redirectTo("/signin?problem=cooldown");
        await startSession(user.id);
        return redirectTo(user.name === null ? `/welcome?next=${encodeURIComponent(started.next)}` : started.next);
      },
    },
  },
});
