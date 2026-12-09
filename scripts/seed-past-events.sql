-- The Claude Community KL events that already happened, as Done ideas.
-- Safe to run more than once: each idea is matched by its Luma link.
--   Local:      npm run db:seed
--   Production: npx cf d1 raw <database-id> --sql="$(cat scripts/seed-past-events.sql)"

INSERT OR IGNORE INTO users (id, name, email, email_verified, notify, created_at)
VALUES ('organiser-hazli', 'Hazli Johar', NULL, 0, 0, 1765533600000);

INSERT INTO ideas (user_id, title, body, category, status, event_date, event_url, official_reply, replied_at, created_at, updated_at)
SELECT 'organiser-hazli',
  'Claude Code meetup in Kuala Lumpur',
  'The first Claude Code meetup in Malaysia. An open evening for builders, engineers, founders and designers: show and tell with finished or half-built projects, live demos with feedback from the room, and a roundtable on workflows, tips and the problems people hit.',
  'event', 'done', '2025-12-12', 'https://luma.com/kstsb825',
  'Thank you to everyone who came to Wisma E&C for the first one. Attendees received API credits from the Anthropic community team afterwards.',
  1765533600000, 1765533600000, 1765533600000
WHERE NOT EXISTS (SELECT 1 FROM ideas WHERE event_url = 'https://luma.com/kstsb825');

INSERT INTO ideas (user_id, title, body, category, status, event_date, event_url, official_reply, replied_at, created_at, updated_at)
SELECT 'organiser-hazli',
  'Claude workshop for accountants',
  'A finance edition for accountants, tax agents and auditors: using Claude to automate reconciliations, speed up audits, simplify tax prep and cut the busywork out of month-end close. For people already trying AI in their practice and for those wondering where to start.',
  'event', 'done', '2026-08-28', 'https://luma.com/claude-slrd',
  'Held at Liberal Latte. Everyone who joined the workshop received $50 in Claude API credits.',
  1787900400000, 1787900400000, 1787900400000
WHERE NOT EXISTS (SELECT 1 FROM ideas WHERE event_url = 'https://luma.com/claude-slrd');

INSERT INTO ideas (user_id, title, body, category, status, event_date, event_url, official_reply, replied_at, created_at, updated_at)
SELECT 'organiser-hazli',
  'Claude for marketing and creatives',
  'An afternoon for designers, filmmakers, writers, musicians and marketers, opening with a one-hour hands-on workshop on editing with Claude. Then members share their work, including what it cost and what failed, followed by a stuck clinic where the room helps with real problems. No pitches, no selling.',
  'event', 'done', '2026-11-19', 'https://luma.com/claude-458v',
  'Held at WORQ KL Gateway, co-hosted with Ken Ooi, Brendan Beh, Chloe and Gabriel Yong.',
  1795068000000, 1795068000000, 1795068000000
WHERE NOT EXISTS (SELECT 1 FROM ideas WHERE event_url = 'https://luma.com/claude-458v');
