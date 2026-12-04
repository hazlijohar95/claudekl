import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { siteUrl } from "./site";

// The site answers on www too, and a sign-in cookie belongs to one host. A
// member signed in on one would be a stranger on the other, so the board
// lives on the main address only.
const oneHost = createMiddleware().server(({ next, request }) => {
  const url = new URL(request.url);
  const site = new URL(siteUrl);
  if (url.host !== `www.${site.host}` || (request.method !== "GET" && request.method !== "HEAD")) return next();
  url.protocol = site.protocol;
  url.host = site.host;
  return Response.redirect(url, 301);
});

// Another site must not be able to act as a signed-in member. Every server
// function call, and every request that isn't a plain read, has to come from
// this site's own pages. Ordinary links in (GET) are untouched, so a link
// from WhatsApp, an email or GitHub's sign-in redirect still opens.
const csrf = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn" || (ctx.request.method !== "GET" && ctx.request.method !== "HEAD"),
});

// What the Worker renders depends on who is signed in, so no browser or CDN
// may keep a copy to show someone else. (The landing page is a static file
// and never reaches the Worker.)
const noStore = createMiddleware().server(async ({ next }) => {
  const result = await next();
  result.response.headers.set("Cache-Control", "private, no-store");
  return result;
});

export const startInstance = createStart(() => ({ requestMiddleware: [oneHost, csrf, noStore] }));
