import { createFileRoute } from "@tanstack/react-router";
import { parseNext } from "../../../ideas/domain";
import { beginGithub, githubConfigured } from "../../../ideas/github.server";

const redirectTo = (location: string) => new Response(null, { status: 302, headers: { Location: location } });

/** "Continue with GitHub": off to GitHub's approval page. */
export const Route = createFileRoute("/auth/github/")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const url = new URL(request.url);
        if (!githubConfigured()) return redirectTo("/signin?problem=github");
        return redirectTo(beginGithub(url.origin, parseNext(url.searchParams.get("next"))));
      },
    },
  },
});
