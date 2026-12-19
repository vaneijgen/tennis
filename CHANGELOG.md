# Changelog

All notable improvements to **TENNIS OP WOENSDAG — Tussenstop Fantasy**.

## v1.3.0 — 2026-12-19 (Edge Function JWT Auth Wiring)
- Added `supabase/functions/pin-login/index.ts` (verifies/sets 4-digit PIN via `service_role` bcrypt RPCs and returns a real Supabase Auth session with immutable `app_metadata`).
- Wired `js/store.js` (`v3`) with `getAuthenticatedPlayerId()`, `onAuthStateChange()`, `loadPlayersPublic()`, `signOut()`, and `invokePinLogin()` (`sb.auth.setSession()`).
- Updated `js/app.js` so logged-out visitors load only `players_public` (preventing `401` errors after strict RLS), reload protected tables immediately after JWT login, and listen for `SIGNED_OUT`.
- Aligned `supabase/auth-rls-upgrade.sql` to read `auth.jwt() -> 'app_metadata'` and revoke `verify_player_pin` / `set_player_pin` from `public, anon, authenticated`.
- Bumped `sw.js` cache to `de-beekers-v16`.

## v1.2.0 — 2026-12-19 (Modular Architecture, Dark Mode & UI Security Tests)
- **Modularized `js/app.js`** from 2,509 lines down to **1,316 lines (-47.5%)** by extracting:
  - `js/ui/icons.js` (inline SVG icon set)
  - `js/ui/utils.js` (escaping, sanitization, state lookup & Web Push helpers)
  - `js/ui/views.js` (pure renderers for Login, Woensdag, Fantasy, Stand & Stats)
  - `js/ui/modals.js` (pure renderers for all 6 modal dialogs)
- **Closed all remaining attribute escaping gaps** (`option value`, `data-toggle-attend`, `data-toggle-fantasy-player`, `data-set-captain`, `data-delete-award`, `data-edit-score`, `data-swap-player`, `award-key-select`, `award-player-select`, `confirmTone`).
- **Reduced inline `style="..."` attributes from 151 to 10** (only dynamic avatar hex colors and budget bar width remain) in favor of semantic CSS classes in `css/styles.css`.
- **Added `prefers-color-scheme: dark` theme** keeping Roland Garros identity and AA contrast.
- **Added `tests/ui.test.mjs`**: XSS/injection escaping and render smoke tests across Login, PIN, all 4 tabs, and all 6 modals.
- **Automated CI module discovery** in `.github/workflows/ci-deploy.yml` so new JS files are automatically syntax-checked and verified against `sw.js` `CORE_ASSETS` (`de-beekers-v15`).
- **Added `supabase/auth-rls-upgrade.sql`**: ready-to-deploy Phase 2 blueprint for Supabase Auth JWTs, server-side Fantasy deadlines (`Europe/Brussels`), pre-deadline pick privacy, and strict RLS.

## v1.1.0 — 2026-12-19 (Security, Correctness, PWA & DST Push)
- Revoked `EXECUTE` on `reset_player_pin` from `public, anon, authenticated` in `supabase/schema.sql`.
- Added `NOT VALID` `CHECK` constraints for `avatar_color`, `tennisstats_id`, `fantasy_picks`, and `https://` push endpoints; guarded `replace_round_matches` against empty rounds; added `unique (date)` index on `matchdays`.
- Fixed chronological sorting in `store.loadAll()` and `shuffler.js` before `.slice(-24)`.
- Fixed `store.hasRoundMatches()` to throw on errors instead of returning `false`.
- Improved `stats.js`: `bestPartner` favors `>= 2` matches; `captainCurseCount` uses net matchday record.
- Added `?demo=1` local demo toggle in `js/config.js`, `package.json` scripts, DST-safe Monday push (`Europe/Brussels` 19:00), and scoped least-privilege GitHub Actions permissions.
- Upgraded `sw.js` with 3.5s fetch timeout + Google Fonts caching; fixed `manifest.json` icon dimensions (`500×500`, `purpose: "any"`) and `.court-name`/`.vs-pill` WCAG AA contrast.
