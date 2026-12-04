# claudekl.com

Landing page and ideas board for Claude Community Kuala Lumpur. TanStack Start on Cloudflare Workers, configured in `cloudflare.config.ts` and run with the `cf` CLI. The landing page is prerendered; the board is rendered by the Worker.

Maintained by [Hazli Johar](https://github.com/hazlijohar95), the official Claude Ambassador for Kuala Lumpur, Malaysia.

```bash
npm install
npm run dev      # http://localhost:3417
npm run deploy   # cf deploy, with secrets from .secrets.env
```

- Links, programs, mascot lines: `src/site.ts`. A channel with `href: null` shows as "Soon".
- Brand assets in `public/brand/` were generated with the Claude Community city-assets skill (`generate.py "Kuala Lumpur"`). Icons in `public/brand/icons/` are cut from the official plates.
- Sound: every effect is synthesised with `@web-kits/audio` in `src/sound.ts` (no audio files). The library loads on the first click or key press; the header toggle mutes it and is remembered. Add a tap to any link or button with `data-sound="tap"`.
- Mascots: Sang Kancil (`src/components/Kancil.tsx`) and pixel Clawd (`src/components/Clawd.tsx`).
- Logo set in `public/brand/logo/` (badge, lockup, symbol, tile). The header/footer lockup uses the official Claude spark, traced once from the ambassador kit deck into `brand-src/claude-spark.svg`. Text is outlined from the brand fonts, so no font files ship. Rebuild with:
  `python3 scripts/build-logo.py <city-community-assets>/assets/fonts`
- Headings use Anthropic Serif Display Light from the event kit, subset into `src/fonts/` with `python3 scripts/subset-fonts.py <kit>/03\ Font\ files`. The kit has no italic, so the serif is never set italic. Body and label fonts are open-source (Space Grotesk, JetBrains Mono).

## Ideas board

`/ideas` is where members post ideas, join them, offer help and comment, and where the organiser replies and sets a status. It runs on the Worker with a D1 database (`DB`), Cloudflare Email Service (`EMAIL`) and Turnstile.

Run it locally:

```bash
cp .dev.vars.example .dev.vars
cf d1 migrations apply 0c752f00-f881-44a0-8bc1-6766c643196a --local
npm run dev
```

In dev no email leaves the machine. The sign-in link is printed in the terminal on a `[dev mail]` line. To act as the organiser, set `ADMINS=email:you@example.com` in `.dev.vars` and sign in with that address.

Where things live:

- `src/ideas/domain.ts` holds the rules and no I/O. The categories, the kinds of help, the statuses and `TRANSITIONS` are defined there once. `TRANSITIONS` says which status may follow which, and which moves email the people who joined. Change a rule there and the admin form, the server check and the emails follow.
- `src/ideas/*.server.ts` is the database, sessions, email, GitHub and Turnstile. `src/ideas/*.functions.ts` is what the pages call. Every one parses its input, and every admin one starts with `requireAdmin()`.
- `src/start.ts` rejects server function calls and non-GET requests that come from another site, and marks every Worker response `no-store`.
- `migrations/` is the schema. Bindings live in `cloudflare.config.ts`; `cf dev` and `cf build` write their types to `.cloudflare/types`.

Before the first deploy:

1. The D1 database `claudekl-ideas` exists (id in `cloudflare.config.ts`). Apply the schema with `cf d1 migrations apply 0c752f00-f881-44a0-8bc1-6766c643196a` from the repo root.
2. Onboard `claudekl.com` as a sending domain in Cloudflare Email Service. `EMAIL_FROM` in `cloudflare.config.ts` must be an address on it. Sending to members needs the Workers Paid plan; the free plan sends only to verified destination addresses.
3. Create a Turnstile widget for `claudekl.com` and a GitHub OAuth app with the callback `https://claudekl.com/auth/github/callback`.
4. Put `ADMINS`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.secrets.env` (gitignored, same format as `.dev.vars`). `npm run deploy` uploads them with the new version.
5. `npm run deploy`.

`ADMINS` is a comma-separated list of `email:someone@example.com` and `github:12345` entries. The GitHub entry is the numeric account id (`gh api users/<login> --jq .id`), because a username can change hands.

## License

The source code is released under the [MIT License](LICENSE). Contributions are welcome.

The license does not cover the Claude and Claude Community names, logos and brand artwork in `public/brand/` and `brand-src/`; see [TRADEMARKS.md](TRADEMARKS.md).
