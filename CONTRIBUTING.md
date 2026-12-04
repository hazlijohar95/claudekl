# Contributing

This repo holds the code for [claudekl.com](https://claudekl.com). Anyone can see the issues, the pull requests and the decisions on them.

Got an idea for an event, a workshop or the community in general? Post it on the [ideas board](https://claudekl.com/ideas), where everyone can vote on it. This repo is for the website's code.

## How it works

1. **Want to change the site?** [Open an issue](https://github.com/hazlijohar95/claudekl/issues/new/choose) with the Website change or bug form.
2. **Talk about it.** Anyone can comment or react with 👍.
3. **Decision.** The maintainer labels the issue:
   - `accepted`: go ahead, anyone can build it.
   - `wontfix`: not doing it, with a reason in the comments.
4. **Build it.** Comment "I'll take this" on an accepted issue so nobody doubles up. Fork the repo, make the change, and open a pull request that says `Closes #<issue number>`.
5. **Review.** The checks must pass and the maintainer reviews it. Once merged, it goes live on claudekl.com with the next deploy.

Small things (a typo, a new mascot line, a terminal command) don't need an issue first. Just open the pull request.

## Your first pull request

Never contributed to open source before? Start here. Each one is a single small edit.

- **Teach a mascot a new line.** When you tap Sang Kancil or Clawd on the site, they say something in a speech bubble. Those lines are lists in `src/site.ts` (`kancilLines`, `klClawdLines`, `sfClawdLines`, `mamakLines`, `hallLines`). Add one. Keep it short.
- **Add a terminal command.** The terminal on the site runs commands like `/where` and `/teh-tarik`. They live in the `run` function in `src/components/Terminal.tsx`. Add a new `case`.

Look for issues labelled [`good first issue`](https://github.com/hazlijohar95/claudekl/labels/good%20first%20issue) for more.

## Running it locally

You need Node 22 or newer.

```bash
git clone https://github.com/<your-username>/claudekl.git
cd claudekl
npm install
npm run dev        # http://localhost:3417
```

Before you open a pull request:

```bash
npm run typecheck
npm run build
```

## Where things live

| What | Where |
| --- | --- |
| Links, programs, stickers, mascot lines | `src/site.ts` |
| The page layout | `src/routes/index.tsx` |
| Each section | `src/components/` |
| Styles | `src/styles/app.css` |
| Sound effects | `src/sound.ts` |
| Brand artwork | `public/brand/` (see below) |

## Ground rules

- Keep it friendly. This is a community page, not a product.
- One change per pull request. Small pull requests get merged faster.
- TypeScript only, no `any`.
- Don't add or edit Claude or Anthropic brand artwork. It isn't covered by the MIT License; see [TRADEMARKS.md](TRADEMARKS.md).
- Code you contribute is released under the [MIT License](LICENSE).

Questions? Open an issue. Jom!
