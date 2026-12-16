# Range First — Preflop GTO Trainer

A 6-max preflop trainer with two modes:

- **Preflop Drill** — you get a random hand and position, decide fold or
  raise first in, and get graded against an approximated GTO opening range.
- **vs NPCs** — play hands at a 6-max table against five computer opponents
  whose decisions come from the same range data.

Optional email/password accounts (via Supabase) save your lifetime drill
stats across devices.

## Preflop Drill

- Positions UTG / HJ / CO / BTN / SB at three stack depths (20 / 40 / 100bb)
- Fold-or-raise decision graded against the range for that spot
- 13x13 range matrix, revealed after each decision, with your hand highlighted
- Session stats (accuracy, hands, streak, best streak) and a recent-hands log
- Lifetime stats: saved in this browser, or to your account when signed in
- Keyboard shortcuts: `F` fold, `R` raise, `N` / space for the next hand

## vs NPCs

- You plus five NPCs (Nova, Ravi, Ida, Wolf, Coop) at a 6-max table. The
  button moves one seat each hand, so you play every position over time.
- Blinds are 0.5 / 1bb and everyone starts at 100bb. Stacks carry over from
  hand to hand and top back up to 100bb if they would start a hand below 1bb.
- **One preflop betting round only:** open to 2.5bb, 3-bet to 3x, then jam.
  No raising past a jam.
- If two or more players are still in when betting closes, the board runs
  out to a 5-card showdown with no postflop betting.
- **Side pots:** when someone is all-in for less than others put in, the
  chips are split into a main pot and side pots, and each pot goes to the
  best hand among the players in it. An over-bet nobody could match is
  returned to its owner. See `src/lib/pots.js`.
- **How NPCs decide** (`src/lib/npcEngine.js`): they open with their
  position's drill range. Facing a raise they continue only with hands in that
  range, 3-betting the strongest slice and calling the rest. Facing a 3-bet or
  a jam only premiums continue. BB defends with the BTN range. This is a
  simplification, not solver output.

## Accounts

Accounts are optional. Without one, lifetime drill stats live in
`localStorage`. Sign up or log in from the account button in the header
(email + password, Supabase Auth). When you sign in, the app loads your saved
totals; if the account has none yet, it uploads this browser's totals as the
starting point. After that every drill answer is synced.

Only lifetime drill totals (hands played, hands correct) are stored. NPC
results and session stats are not saved.

### Setting up Supabase

1. Create a project at [supabase.com](https://supabase.com) and copy the
   project URL and anon (public) key.
2. Put them in `.env.local` (gitignored):
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
   For the deployed site, add the same two variables in Vercel under
   Project Settings > Environment Variables.
3. In the Supabase SQL Editor, run `supabase/drill_stats.sql`. It creates
   the `drill_stats` table with Row Level Security so each user can only
   read and write their own row.
4. If email confirmation is on (the Supabase default), new users have to
   click the link in their confirmation email before they can log in.

The app still runs without these variables; it logs a warning and accounts
won't work.

## On the range data

`src/lib/ranges.js` ranks all 169 starting hands in a hand-curated order
shaped to match commonly published 100bb 6-max opening charts, and each
position opens the top N% of combos. Shorter stacks shrink the range and also
reorder it, so speculative hands (small pairs, low suited connectors) drop
out first. It is a realistic approximation for drilling, **not** licensed
solver output, so borderline hands may differ from a real solver. You can
swap in real solver exports later; nothing else needs to change as long as
`getRange()` keeps returning `{ set, pct }`.

## Run it locally

```bash
npm install
npm run dev      # dev server
npm test         # unit tests (Vitest)
npm run build    # production build in dist/
```

## Deploying to Vercel

This is a static Vite app:

1. Import the GitHub repo in Vercel (**Add New → Project**).
2. Vercel detects **Vite**; keep `npm run build` and output `dist`.
3. Add the two `VITE_SUPABASE_*` environment variables if you want accounts.
4. Deploy. Every push to `main` redeploys.

## Tests

Unit tests live in `src/lib/__tests__/` and cover:

- `handEval.js`: every hand category, wheel straights, best-5-of-7 selection,
  kickers and split pots
- `ranges.js`: the 169 hand types, range sizes against their target %, range
  widening by position, and short-stack reshaping
- `pots.js`: main and side pot construction, uncalled bets and payouts

## Roadmap

1. **Facing-a-raise drills** (call / 3-bet / fold) for the Preflop Drill
2. **Per-hand history and a leak-drill mode**: store each decision, then
   re-serve your worst `(position, hand)` spots
3. **Postflop betting** in NPC mode
4. **EV-loss estimates** per decision
5. **Postflop spots** from precomputed solver output stored as static JSON

## Project structure

```
src/
  App.jsx                 header, mode switch, account widget
  DrillGame.jsx           Preflop Drill mode
  NpcGame.jsx             vs NPCs mode (betting, showdown, pots)
  components/
    Table.jsx             table + card rendering
    AccountWidget.jsx     sign up / log in modal
  context/AuthContext.jsx Supabase auth state
  lib/
    ranges.js             range model
    npcEngine.js          NPC decisions and raise sizing
    handEval.js           best-5-of-7 hand evaluator
    pots.js               main/side pot split and payouts
    deck.js               dealing and shuffling
    drillStats.js         Supabase reads/writes for lifetime stats
    storage.js            localStorage helpers
    supabaseClient.js     Supabase client
  __tests__ (in lib/)     Vitest unit tests
supabase/drill_stats.sql  table + RLS policies
```
