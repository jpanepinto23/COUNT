@AGENTS.md

# Before opening a PR
- Run `npm run build` and `npm run lint`. The build must pass. Lint already has old errors, so just don't add new ones.
- Check the change at phone width, logged out and logged in.
- Show me a preview. I approve merges.

# Database
- Never delete user data. Ask before any migration or write to live data.
- Live rewards come from the `public.rewards` table, so code edits alone don't change the store.
- New `users` columns the app writes to need a column-level `GRANT UPDATE` for `authenticated`.
- `.claude/hooks/block-destructive-db.mjs` blocks destructive database commands. Don't work around it. If one is really needed, give me the SQL to run myself.

# Decisions
- Coins: verified 500, unverified 200, 7-day streak +50%. No tier multiplier. Source of truth is `lib/points.ts`.
- Day boundaries use US Eastern time (`lib/day.ts`).
- Blog byline is "COUNT", not my name.
