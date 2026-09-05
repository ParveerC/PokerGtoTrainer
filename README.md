# Range First — Preflop GTO Trainer (v1)

A single-player preflop **RFI (raise-first-in)** drilling tool for 6-max. You
get dealt a random hand and a random position, decide fold or raise, and get
scored against an approximated GTO opening range, with a live 13x13 range
matrix.

This is a **v1 scoped down from the full spec you asked about** — see
"Roadmap" below for what's deliberately left out and why.

## What's in v1

- Hand + position generator (UTG / HJ / CO / BTN / SB), 3 stack depths (20/40/100bb)
- Fold-or-raise decision engine graded against a range model
- 13x13 range matrix, revealed after each decision, with your hand highlighted
- Session stats: accuracy, hands played, streak, best streak
- Recent-hands log
- Keyboard shortcuts: `F` fold, `R` raise, `N` / space for next hand
- Dark felt-table visual design, mobile-responsive

**On the range data:** `src/lib/ranges.js` ranks all 169 starting hands with
the Chen heuristic and takes the top N% of card-weighted combos per position
(target % set from commonly-cited 100bb 6-max GTO frequencies). It's a
realistic, well-shaped approximation for drilling — but it is **not** licensed
solver output, so exact borderline hands may differ from a real solver. Swap
this file out later if you get access to real PioSOLVER/GTO Wizard exports;
nothing else in the app needs to change as long as `getRange()` keeps
returning `{ set, pct }`.

## Run it locally

```bash
npm install
npm run dev
```

Open the printed `localhost` URL. `npm run build` produces a production
build in `dist/`.

## Deploying to Vercel

This is a static Vite app, so it's a zero-config deploy:

1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project**, import the repo.
3. Framework preset: Vercel auto-detects **Vite**. Leave build command as
   `npm run build` and output directory as `dist`.
4. Deploy. Every push to `main` will auto-redeploy.

Or from the CLI: `npx vercel` from this folder.

## Adding Supabase later (progress tracking / accounts)

v1 keeps everything in memory (per the original spec: single-player logic
can live entirely client-side, and only persistence needs a backend). When
you're ready to add persistent stats, leak-drill history, or accounts across
devices:

1. Create a project at supabase.com, grab the project URL and anon key.
2. `npm install @supabase/supabase-js`
3. Add a `src/lib/supabaseClient.js`:
   ```js
   import { createClient } from '@supabase/supabase-js';
   export const supabase = createClient(
     import.meta.env.VITE_SUPABASE_URL,
     import.meta.env.VITE_SUPABASE_ANON_KEY
   );
   ```
4. Put the URL/key in a `.env.local` (`VITE_SUPABASE_URL=`, `VITE_SUPABASE_ANON_KEY=`)
   locally, and as Environment Variables in the Vercel project settings for
   production.
5. Suggested first table — a `hand_results` row per decision:
   `id, user_id, hand_type, position, stack_key, action, correct_action, is_correct, created_at`.
   That alone unlocks persistent accuracy trends and a real leak-drill mode
   (query the worst-accuracy `(position, hand_type)` buckets and re-serve
   those hands preferentially).
6. Use Supabase Auth (magic link or Google OAuth) for accounts — no need to
   build your own auth.

## Roadmap (from the full spec, not yet built)

Roughly in the order I'd tackle them:

1. **Facing-a-raise spots** (call / 3-bet / fold) — reuses the same range
   engine with a tighter "continue" threshold; biggest bang for the buck
   next.
2. **Persistence + leak-drill mode** — via Supabase as above.
3. **EV-loss estimate per decision** — needs either a simplified equity
   model or precomputed EV deltas per hand/position; more involved than the
   binary in/out-of-range grading v1 uses.
4. **Postflop spots** — the expensive one. Realistic path is precomputing a
   limited set of common flop textures/bet-tree spots offline and storing
   the solver output as static JSON, rather than solving live.
5. **Custom scenario builder, quiz mode, range-vs-range equity calculator**
   — nice-to-haves, straightforward once (1)–(2) exist.

## Project structure

```
src/
  App.jsx          main trainer UI + game loop
  App.css          design tokens + styles
  lib/ranges.js     Chen-score range model
  lib/deck.js       card dealing
```
