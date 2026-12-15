# 🎾 Gravel Woensdag — Tennis & Fantasy App

Een lichte, veilige, toegankelijke en speelse PWA in **Roland Garros-stijl** voor de woensdagavond tennisgroep. Gebouwd zonder zware build-tools, met **CI/CD via GitHub Actions**, **GitHub Pages** en **Supabase**.

## ✨ Functies
- **Simpele & Veilige PIN-login**:
  - Tik op je naam + 4-cijferige pincode (met 2-staps bevestiging bij eerste aanmelding, fysiek toetsenbord-support en brute-force cooldown).
  - In Supabase worden pincodes server-side geverifieerd met `bcrypt` (`pgcrypto`) zodat hashes nooit naar de browser lekken. Lokaal wordt `PBKDF2` (100.000 iteraties) gebruikt.
- **Slimme Dubbel-Loter (2 courts, 4 duo's)**:
  - 8 vaste spelers (Maarten 40, Bert 30, Tim 25, Dirk 10, Tom 5, Bjorn 5, Berty 5, Joris 3) + invallers (**Kathleen Swennen**, **Sam**, plus extra invallers).
  - Voorkomt ongelijke matchen (nooit 5+3 tegen 40+30), minimaliseert herhaling van partners én tegenstanders, én ondersteunt **handmatig spelers wisselen** met 2 tikken.
  - **1-tik WhatsApp-delen**: deel de loting of de wekelijkse uitslagen & stand rechtstreeks in jullie WhatsApp-groep.
- **Gravel Fantasy + AI-Scout**:
  - Kies elke week **4 spelers** binnen **65 punten** + **1 Kapitein (2x punten)**.
  - **Gouden Scout-Tip 💡** & recente vorm-badges per speler op basis van prijs/kwaliteit.
- **Klassement, Grappige Hall of Fame & Backup**:
  - Standaard stats (W-G-V, win%, games saldo, beste partner, winstreeks) + Grappige Hall of Fame.
  - **JSON Backup download** en duidelijke privacy-info in Instellingen.
  - **PWA + Service Worker (`sw.js`)**: installeerbaar op het beginscherm en bestand tegen zwakke Wi-Fi op de club.

---

## 🚀 1. Direct lokaal testen (Demo-modus)
```bash
cd /home/berty/woensdag-tennis
python3 -m http.server 8080
```
Open [http://localhost:8080](http://localhost:8080).

---

## ☁️ 2. Live zetten met Supabase (gratis database)
1. Maak een gratis project op [supabase.com](https://supabase.com).
2. Ga naar **SQL Editor → New query**, plak [`supabase/schema.sql`](./supabase/schema.sql) en klik **Run**.
3. Kopieer bij **Project Settings → API** je **Project URL** en **anon public key** naar [`js/config.js`](./js/config.js).

---

## 🌍 3. Automatisch live via GitHub Pages + GitHub Actions
1. Push deze map naar je GitHub repository (branch `main`).
2. Ga op GitHub naar **Settings → Pages** en kies bij **Source**: **GitHub Actions**.
3. De workflow [`.github/workflows/ci-deploy.yml`](./.github/workflows/ci-deploy.yml) draait bij elke push automatisch alle tests en zet de nieuwe versie live!

---

## 🧪 Tests draaien
```bash
node --test tests/logic.test.mjs
```
