# 🎾 DE BEEKERS — Tussenstop Fantasy

Een lichte, veilige, toegankelijke en speelse PWA in **Roland Garros-stijl** voor de woensdagavond tennisgroep. Gebouwd zonder zware build-tools, met **CI/CD via GitHub Actions**, **GitHub Pages** en **Supabase**.

## ✨ Functies
- **Simpele & Veilige PIN-login**:
  - Tik op je naam + 4-cijferige pincode (met 2-staps bevestiging bij eerste aanmelding, fysiek toetsenbord-support en brute-force cooldown — zowel lokaal als server-side in Supabase).
  - In Supabase worden pincodes server-side geverifieerd met `bcrypt` (`pgcrypto`) zodat hashes nooit naar de browser lekken. Lokaal wordt `PBKDF2` (100.000 iteraties) gebruikt.
- **Slimme Dubbel- & Enkel-Loter (4, 6 of 8 spelers)**:
  - 8 vaste spelers (Maarten 40, Bert 30, Tim 25, Dirk 10, Tom 5, Bjorn 5, Berty 5, Joris 3) + vaste gasten (**Katleen Swennen** 55 ptn, **Stef Paredis** 35 ptn, **Sam Aerts** 10 ptn) en zelf toe te voegen invallers.
  - **8 spelers:** 2 dubbels (Court 1 & 2) · **6 spelers:** 1 dubbel + 1 enkel · **4 spelers:** 1 dubbel.
  - Voorkomt ongelijke matchen (nooit 5+3 tegen 40+30), minimaliseert herhaling van partners én tegenstanders, én ondersteunt **handmatig spelers wisselen** met 2 tikken en **multi-set scores** (1–3 sets incl. onafgewerkte sets).
  - **1-tik WhatsApp-delen**: deel de loting of de wekelijkse uitslagen & stand (inclusief directe applink) in jullie WhatsApp-groep.
- **Tussenstop Fantasy + Vorm & Waarde-Scout**:
  - Kies elke week **2 tot 4 spelers** binnen **65 punten** + **1 Kapitein (2x punten)** (+5 Confidence Booster als je jezelf als Kapitein kiest).
  - **Gouden Vorm-Tip 💡** & recente vorm-badges per speler op basis van prijs/kwaliteit over de laatste 3 speeldagen (met lichte demping bij kleine steekproef).
  - Sluit automatisch op **woensdag om 20:00** lokale tijd of zodra er een uitslag is ingevuld.
- **Klassement, Grappige Hall of Fame, Push & Backup**:
  - Standaard stats (W-G-V, sets, win%, games saldo, beste partner, winstreeks) + Hall of Fame met gedeelde 1e plaatsen.
  - **Maandagavond Web Push (19:00 Europe/Brussels, DST-veilig)** (aan- én uitzetten in Instellingen met actuele status-badge; op iOS via Beginscherm).
  - **JSON Backup download**, bevestigingsdialogen voor destructieve acties (met veilige standaardfocus op Annuleer), focusbehoud en duidelijke privacy-info.
  - **PWA + Service Worker (`sw.js`)**: installeerbaar op het beginscherm met **network-first + 3,5s timeout**, Google Fonts caching en automatische **dark mode** (`prefers-color-scheme: dark`). *(Let op: voor offline opstarten in live Supabase-modus blijft internet nodig voor de CDN-import van Supabase JS.)*

---

## 🚀 1. Direct lokaal testen (Demo-modus)
Start een lokale server en voeg `?demo=1` toe aan de URL (je hoeft `js/config.js` niet meer aan te passen):
```bash
cd /home/berty/Documents/woensdag-tennis
npm run serve
```
Open [http://localhost:8080?demo=1](http://localhost:8080?demo=1).

---

## ☁️ 2. Live zetten / bijwerken met Supabase (schema v3)
1. Maak een gratis project op [supabase.com](https://supabase.com).
2. Ga naar **SQL Editor → New query**, plak [`supabase/schema.sql`](./supabase/schema.sql) en klik **Run** (de migraties zijn veilig herhaalbaar op bestaande databases).
3. Schema v3 (verhard) voegt o.a. toe:
   - Server-side `pin_attempts` rate limiting & `search_path` op `security definer` functies
   - **`reset_player_pin` afgesloten voor `public`/`anon`/`authenticated`** (reset een vergeten PIN enkel via Supabase SQL Editor: `select reset_player_pin('speler_id');`)
   - Transactionele `replace_round_matches` RPC (blokkeert lege rondes) & veilige `delete_guest_player` RPC
   - `unique` index op `matchdays(date)` en `unique (matchday_id, awarded_by)` op `matchday_awards`
   - Extra `CHECK`-constraints voor `avatar_color`, `tennisstats_id`, `fantasy_picks` (budget ≤ 65, 2–4 spelers) en `https://` push-endpoints
   - `push_subscriptions` afgeschermd van publiek uitlezen (enkel lezen via `service_role`)
   - **Volgende beveiligingsstap (aanbevolen vóór publieke uitrol):** zie [`supabase/auth-rls-upgrade.sql`](./supabase/auth-rls-upgrade.sql) — blueprint voor Supabase Auth / Edge Function JWT's zodat RLS per gebruiker (`auth.uid()` / `player_id`), server-side deadlines en pre-deadline Fantasy-privacy afgedwongen worden.
4. Kopieer bij **Project Settings → API** je **Project URL** en **anon public key** naar [`js/config.js`](./js/config.js).

---

## 🌍 3. Automatisch live via GitHub Pages + GitHub Actions
1. Push deze map naar je GitHub repository (branch `main`).
2. Ga op GitHub naar **Settings → Pages** en kies bij **Source**: **GitHub Actions**.
3. De workflow [`.github/workflows/ci-deploy.yml`](./.github/workflows/ci-deploy.yml) draait bij elke push:
   - `node --check` op alle JS-modules (incl. `matchScore.js`, `sw.js` en `scripts/send-monday-push.mjs`)
   - Controle of `sw.js` alle JS-bestanden precachet
   - `node --test tests/logic.test.mjs`
   - Publiceert alleen de runtime-bestanden (`_site/`) naar GitHub Pages (dus zonder `supabase/`, `scripts/`, `tests/` of `README.md`).

---

## 🧪 Tests & architectuur
De UI is modulair opgesplitst in `js/ui/` (`icons.js`, `utils.js`, `views.js`, `modals.js`) met een lichte controller in `js/app.js`. Alle wijzigingen staan in [`CHANGELOG.md`](./CHANGELOG.md).
```bash
npm run check
npm test
```
