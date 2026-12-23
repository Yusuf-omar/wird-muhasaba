# وِرْدُ المُحاسَبةِ اليَومي

A weekly Arabic tracker with a one-day phone view, a printable sheet and two-friend streaks.

- Static site, no build step (GitHub Pages serves the repository root).
- Personal data stays in the browser. Friend streaks store only a name and whether each day was completed (Supabase, `db/schema.sql`).
- The Supabase key in `friends.js` is the publishable one, meant to be public.

Tests: `node --test` for the rules; `db/test.sql` for the streak functions (run on a throwaway Postgres after `db/schema.sql`).
