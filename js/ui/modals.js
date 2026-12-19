// Pure modal renderers (Score, Award, Add Guest, New Matchday, Settings, Confirm)
import { CONFIG } from '../config.js';
import {
  DEFAULT_PLAYERS,
  FUNNY_AWARDS,
  getNextWednesdayISO,
} from '../data/defaultData.js';
import {
  evaluateMatchScore,
  formatMatchScore,
  isCompletedSet,
} from '../matchScore.js';
import { computePlayerStats, getHeadToHeadSummary } from '../stats.js';
import {
  escapeHtml,
  getCurrentUser,
  getPlayersMap,
  getSelectedMatchday,
  initials,
  safeHexColor,
  safeTennisStatsId,
} from './utils.js';

const DEFAULT_PLAYERS_BY_ID = new Map(DEFAULT_PLAYERS.map((p) => [p.id, p]));

export function renderModal(ui) {
  if (!ui?.modal) return '';
  const playersMap = getPlayersMap(ui.state);
  const { type, payload } = ui.modal;

  if (type === 'score') {
    const m = ui.state.matches.find((x) => x.id === payload.matchId);
    if (!m) return '';
    const namesA = m.teamAIds.map((id) => playersMap.get(id)?.shortName).join(' & ');
    const namesB = m.teamBIds.map((id) => playersMap.get(id)?.shortName).join(' & ');
    const sets = payload.sets || [{ a: 6, b: 4 }];
    const activeIdx = Math.min(payload.activeSetIdx ?? 0, sets.length - 1);
    const previewSets = sets.filter((s, idx) => idx === 0 || s.a > 0 || s.b > 0);
    const preview = evaluateMatchScore({ sets: previewSets });
    const outcomeLabel = preview.aWon
      ? `Winnaar: ${namesA}`
      : preview.bWon
        ? `Winnaar: ${namesB}`
        : 'Gelijkspel';

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-score">
          <div class="section-label">Court ${m.courtNumber}</div>
          <h2 class="card-title mt-2" id="modal-title-score">Uitslag invullen</h2>

          <div class="score-teams-header">
            <span class="text-green">${escapeHtml(namesA)}</span>
            <span class="muted">vs</span>
            <span class="text-clay text-right">${escapeHtml(namesB)}</span>
          </div>

          <div class="set-editor-list">
            ${sets.map((s, idx) => {
              const done = isCompletedSet(s.a, s.b);
              const isActive = idx === activeIdx;
              return `
                <div class="set-editor-row ${isActive ? 'active' : ''}" data-select-set="${idx}">
                  <div class="set-editor-top">
                    <div class="row-gap-6">
                      <strong class="text-sm">Set ${idx + 1}</strong>
                      ${done
                        ? `<span class="tag tag-green tag-mini">Afgewerkt</span>`
                        : s.a + s.b > 0
                          ? `<span class="tag tag-neutral tag-mini">Onafgewerkt</span>`
                          : ''}
                    </div>
                    ${idx > 0 ? `<button class="btn-ghost btn-remove-set" data-remove-set="${idx}" aria-label="Verwijder set ${idx + 1}">✕</button>` : ''}
                  </div>
                  <div class="score-stepper-grid compact">
                    <div class="stepper-box compact">
                      <div class="stepper-controls compact">
                        <button class="stepper-btn" data-step-score="a" data-set-idx="${idx}" data-delta="-1" aria-label="Set ${idx + 1} score A verlagen">−</button>
                        <span class="stepper-val">${s.a}</span>
                        <button class="stepper-btn" data-step-score="a" data-set-idx="${idx}" data-delta="1" aria-label="Set ${idx + 1} score A verhogen">+</button>
                      </div>
                    </div>
                    <div class="muted fw-700">–</div>
                    <div class="stepper-box compact">
                      <div class="stepper-controls compact">
                        <button class="stepper-btn" data-step-score="b" data-set-idx="${idx}" data-delta="-1" aria-label="Set ${idx + 1} score B verlagen">−</button>
                        <span class="stepper-val">${s.b}</span>
                        <button class="stepper-btn" data-step-score="b" data-set-idx="${idx}" data-delta="1" aria-label="Set ${idx + 1} score B verhogen">+</button>
                      </div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="muted preset-caption">
            Snelle score voor Set ${activeIdx + 1}
          </div>
          <div class="preset-row mt-6" aria-label="Snelle scores">
            ${[[6, 4], [6, 3], [6, 2], [6, 0], [7, 5], [7, 6], [4, 6], [3, 6]].map(([a, b]) => `
              <button class="preset-btn" data-preset-score="${a}-${b}">${a}–${b}</button>
            `).join('')}
          </div>

          ${sets.length < 3 ? `
            <button class="btn btn-outline btn-sm btn-block mt-10" id="btn-add-set">
              + Set ${sets.length + 1} toevoegen (optioneel)
            </button>
          ` : ''}

          <div class="score-summary-bar">
            <div><strong>${formatMatchScore({ sets: previewSets }, ', ')}</strong> · ${preview.gamesA}–${preview.gamesB} games · ${preview.setsWonA}–${preview.setsWonB} sets</div>
            <div class="score-outcome">${escapeHtml(outcomeLabel)}</div>
          </div>

          <div class="modal-actions mt-12">
            <button class="btn btn-outline flex-1" id="btn-close-modal">Annuleer</button>
            <button class="btn btn-clay flex-2" id="btn-confirm-score">Opslaan</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'award') {
    const md = getSelectedMatchday(ui);
    const eligiblePlayers = md?.attendingPlayerIds?.length
      ? ui.state.players.filter((p) => md.attendingPlayerIds.includes(p.id))
      : ui.state.players;

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-award">
          <h2 class="card-title mb-4" id="modal-title-award">Award uitreiken</h2>
          <p class="muted text-xs mb-12">Je mag 1 award per woensdag kiezen — kies dus wijs!</p>
          <div class="form-field">
            <label for="award-key-select">Award</label>
            <select id="award-key-select">
              ${FUNNY_AWARDS.map((a) => `
                <option value="${escapeHtml(a.key)}">${a.emoji} ${escapeHtml(a.title)} (${a.fantasyPoints >= 0 ? `+${a.fantasyPoints}` : a.fantasyPoints} pt)</option>
              `).join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="award-player-select">Speler (aanwezig)</label>
            <select id="award-player-select">
              ${eligiblePlayers.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="award-note-input">Toelichting (optioneel)</label>
            <input type="text" id="award-note-input" maxlength="140" placeholder="bv. dubbele fout op matchpunt" />
          </div>
          <div class="modal-actions">
            <button class="btn btn-outline flex-1" id="btn-close-modal">Annuleer</button>
            <button class="btn btn-clay flex-2" id="btn-confirm-award">Uitreiken</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'addGuest') {
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-guest">
          <h2 class="card-title mb-4" id="modal-title-guest">Gast toevoegen</h2>
          <p class="muted mb-14">Het puntenaantal is optioneel (standaard ${CONFIG.DEFAULT_GUEST_POINTS} ptn).</p>
          <div class="form-field">
            <label for="guest-name-input">Naam *</label>
            <input type="text" id="guest-name-input" maxlength="40" placeholder="bv. Pieter Peeters" />
          </div>
          <div class="form-field">
            <label for="guest-pts-input">Punten (optioneel)</label>
            <input type="number" id="guest-pts-input" min="1" max="100" placeholder="${CONFIG.DEFAULT_GUEST_POINTS}" />
          </div>
          <div class="modal-actions">
            <button class="btn btn-outline flex-1" id="btn-close-modal">Annuleer</button>
            <button class="btn btn-clay flex-2" id="btn-confirm-add-guest">Toevoegen</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'newMatchday') {
    const defaultDate = getNextWednesdayISO();
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-md">
          <h2 class="card-title mb-12" id="modal-title-md">Nieuwe speeldag</h2>
          <div class="form-field">
            <label for="new-md-date">Datum</label>
            <input type="date" id="new-md-date" value="${escapeHtml(defaultDate)}" />
          </div>
          <p class="muted text-xs mb-14">
            Spelers kunnen zich daarna op Aanwezig of Afwezig zetten. De Fantasy sluit automatisch om 20:00.
          </p>
          <div class="modal-actions">
            <button class="btn btn-outline flex-1" id="btn-close-modal">Annuleer</button>
            <button class="btn btn-green flex-2" id="btn-confirm-new-md">Aanmaken</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'settings') {
    const user = getCurrentUser(ui);
    const syncTime = ui.state.lastSyncedAt
      ? new Date(ui.state.lastSyncedAt).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })
      : '—';

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-settings">
          <div class="card-header modal-header-sticky">
            <h2 class="card-title" id="modal-title-settings">Profiel & beheer</h2>
            <button class="btn btn-outline btn-sm" id="btn-close-modal">Sluiten</button>
          </div>

          <div class="settings-profile-box">
            <div class="row-gap-10">
              <span class="avatar" style="background:${safeHexColor(user.avatarColor)}" aria-hidden="true">${initials(user.name)}</span>
              <div>
                <strong>${escapeHtml(user.name)}</strong>
                <div class="muted text-xs">${user.points} ptn${user.isAdmin ? ' · Beheerder' : ''}</div>
              </div>
            </div>
            <button class="btn btn-outline btn-sm" id="btn-logout">Uitloggen</button>
          </div>

          <div class="settings-section">
            <div class="section-label mb-8">Gast toevoegen</div>
            <div class="row-gap-8">
              <input type="text" id="add-sub-name" maxlength="40" placeholder="Naam gast" aria-label="Naam gast" class="inline-input flex-2" />
              <input type="number" id="add-sub-pts" min="1" max="100" placeholder="Ptn (10)" aria-label="Punten (optioneel)" class="inline-input pts-input-wide" />
              <button class="btn btn-green btn-sm" id="btn-add-sub">Toevoegen</button>
            </div>
          </div>

          ${user.isAdmin ? `
            <div class="settings-section">
              <div class="section-label mb-8">Spelerpunten & pincode</div>
              <div class="admin-player-list">
                ${ui.state.players.map((p) => {
                  const tsId = safeTennisStatsId(p.tennisstatsId || DEFAULT_PLAYERS_BY_ID.get(p.id)?.tennisstatsId);
                  return `
                    <div class="admin-player-row">
                      <span class="admin-player-name">
                        ${escapeHtml(p.name)}${p.isReplacement ? ' <span class="muted text-xxs">(gast)</span>' : ''}
                        <span class="pin-status-dot ${p.hasPin ? 'is-set' : ''}" title="${p.hasPin ? 'PIN ingesteld' : 'Nog geen PIN'}" aria-label="${p.hasPin ? 'PIN ingesteld' : 'Nog geen PIN'}"></span>
                      </span>
                      ${tsId ? `<a href="https://tennisstats.be/speler/${tsId}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" title="Bekijk enkel-klassement op tennisstats.be">Enkel ↗</a>` : ''}
                      <input type="number" value="${p.points}" min="1" max="100" data-edit-pts="${escapeHtml(p.id)}" aria-label="Punten van ${escapeHtml(p.name)}" class="pts-input" />
                      <button class="btn btn-outline btn-sm" data-reset-pin="${escapeHtml(p.id)}" ${ui.state.mode === 'supabase' ? 'title="PIN-reset verloopt veilig via Supabase SQL Editor"' : ''}>Reset PIN</button>
                      ${p.isReplacement ? `<button class="btn-ghost" data-delete-guest="${escapeHtml(p.id)}" aria-label="Verwijder gast ${escapeHtml(p.name)}" title="Verwijder gast">✕</button>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div class="settings-section-sm">
            <div class="section-label mb-8">Weergave</div>
            <div class="theme-toggle" role="group" aria-label="Thema kiezen">
              ${[
                ['system', 'Systeem'],
                ['light', 'Licht'],
                ['dark', 'Donker'],
              ].map(([val, label]) => {
                const active = (ui.themeMode || 'system') === val;
                return `<button class="theme-btn ${active ? 'active' : ''}" data-set-theme="${val}" aria-pressed="${active}">${label}</button>`;
              }).join('')}
            </div>
            <div class="section-label mb-8 mt-10">Inzoomen blokkeren</div>
            <div class="theme-toggle theme-toggle-2" role="group" aria-label="Inzoomen blokkeren">
              ${[
                ['on', 'Aan (app-gevoel)'],
                ['off', 'Uit (vrij zoomen)'],
              ].map(([val, label]) => {
                const isOn = ui.zoomLocked !== false;
                const active = (val === 'on') === isOn;
                return `<button class="theme-btn ${active ? 'active' : ''}" data-set-zoom-lock="${val}" aria-pressed="${active}">${label}</button>`;
              }).join('')}
            </div>
          </div>

          <div class="settings-section-sm">
            <div class="list-card-top mb-6">
              <div class="section-label">Meldingen (maandagavond)</div>
              <span class="tag ${ui.pushSubscribed ? 'tag-green' : 'tag-neutral'}">${ui.pushSubscribed ? 'Aan op toestel' : 'Uit'}</span>
            </div>
            <p class="muted text-xs mb-8">
              Ontvang maandagavond om 19:00 een melding om je aanwezigheid voor woensdag te bevestigen (op iPhone: zet de app eerst op je beginscherm).
            </p>
            <div class="row-gap-8 wrap">
              ${ui.pushSubscribed ? `
                <button class="btn btn-outline btn-sm" id="btn-disable-push">
                  Meldingen uitzetten
                </button>
              ` : `
                <button class="btn btn-green btn-sm" id="btn-enable-push">
                  Maandag-melding aanzetten
                </button>
              `}
            </div>
          </div>

          <div class="settings-footer">
            <div class="muted text-xs">
              Modus: ${ui.state.mode === 'supabase' ? 'Supabase Live' : 'Lokaal (Demo)'} · Sync: ${syncTime}
            </div>
            <div class="row-gap-8 wrap">
              <button class="btn btn-outline btn-sm" id="btn-refresh-app">App verversen</button>
              <button class="btn btn-outline btn-sm" id="btn-export-backup">Download backup</button>
              ${ui.state.mode === 'local' ? `<button class="btn btn-outline btn-sm" id="btn-reset-demo">Demo resetten</button>` : ''}
            </div>
            <p class="muted privacy-note">
              Privacy: enkel spelersnamen, scores en Fantasy-keuzes voor de tennisgroep. Geen e-mails of tracking.
            </p>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'playerProfile') {
    const playerStats = computePlayerStats(
      ui.state.players,
      ui.state.matches,
      ui.state.fantasyPicks,
      ui.state.awards,
      ui.state.matchdays
    );
    const rankIdx = playerStats.findIndex((s) => s.player.id === payload.playerId);
    if (rankIdx === -1) return '';
    const st = playerStats[rankIdx];
    const rank = rankIdx + 1;
    const p = st.player;
    const tsId = safeTennisStatsId(p.tennisstatsId || DEFAULT_PLAYERS_BY_ID.get(p.id)?.tennisstatsId);
    const history = Array.isArray(payload.history) ? payload.history : [];
    const viewerId = getCurrentUser(ui)?.id;
    const viewerStat = viewerId ? playerStats.find((s) => s.player.id === viewerId) : null;
    const h2h = viewerStat && viewerId !== p.id ? getHeadToHeadSummary(viewerStat, p.id) : null;
    const gameDiffLabel = st.gameDiff > 0 ? `+${st.gameDiff}` : `${st.gameDiff}`;
    const setDiffLabel = st.setDiff > 0 ? `+${st.setDiff}` : `${st.setDiff}`;
    const currentStreakLabel =
      st.currentStreak > 0
        ? `${st.currentStreak}W op rij`
        : st.currentStreak < 0
          ? `${Math.abs(st.currentStreak)}V op rij`
          : '—';

    const awardBadges = [];
    if (st.giantKillerWins > 0) awardBadges.push(`⚔️ Reuzendoder ${st.giantKillerWins}x`);
    if (st.bagelsGiven > 0) awardBadges.push(`🥯 Bagels ${st.bagelsGiven}x`);
    if (st.captainCurseCount > 0) awardBadges.push(`🏴‍☠️ Kapiteinsvloek ${st.captainCurseCount}x`);
    for (const aw of FUNNY_AWARDS) {
      const count = st.awardCounts[aw.key] || 0;
      if (count > 0) awardBadges.push(`${aw.emoji} ${aw.title} ${count}x`);
    }

    const formatRelSub = (row) => {
      const diff = row.gameDiff > 0 ? `+${row.gameDiff}` : `${row.gameDiff}`;
      return `${row.wins}-${row.draws}-${row.losses} · ${row.winPct}% · ${diff} g`;
    };

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal modal-profile" role="dialog" aria-modal="true" aria-labelledby="modal-title-profile">
          <div class="card-header modal-header-sticky">
            <div class="row-gap-8">
              ${history.length > 0 ? `<button type="button" class="btn btn-outline btn-sm" id="btn-profile-back" aria-label="Terug naar vorig profiel">← Terug</button>` : `<span class="section-label">Spelersprofiel</span>`}
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="btn-close-modal">Sluiten</button>
          </div>

          <div class="profile-modal-head">
            <span class="avatar avatar-lg" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
            <div class="profile-head-meta">
              <h2 class="card-title" id="modal-title-profile">${escapeHtml(p.name)}${p.isReplacement ? ` <span class="tag tag-neutral tag-tiny">Gast</span>` : ''}</h2>
              <div class="muted text-xs mt-2">
                #${rank} in klassement · ${p.points} ptn · ${st.winPct}% winst
              </div>
              ${tsId ? `
                <div class="mt-6">
                  <a href="https://tennisstats.be/speler/${tsId}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">Enkel-klassement ↗</a>
                </div>
              ` : ''}
            </div>
          </div>

          <div class="profile-kpi-grid">
            <div class="profile-kpi">
              <div class="profile-kpi-label">W-G-V</div>
              <div class="profile-kpi-val">${st.wins}-${st.draws}-${st.losses}</div>
              <div class="profile-kpi-sub">${st.played} gespeeld</div>
            </div>
            <div class="profile-kpi">
              <div class="profile-kpi-label">Sets</div>
              <div class="profile-kpi-val">${st.setsWon}-${st.setsLost}</div>
              <div class="profile-kpi-sub">Saldo ${setDiffLabel}</div>
            </div>
            <div class="profile-kpi">
              <div class="profile-kpi-label">Games</div>
              <div class="profile-kpi-val">${st.gamesWon}-${st.gamesLost}</div>
              <div class="profile-kpi-sub">Saldo ${gameDiffLabel}</div>
            </div>
            <div class="profile-kpi">
              <div class="profile-kpi-label">Reeks</div>
              <div class="profile-kpi-val">${st.bestStreak}</div>
              <div class="profile-kpi-sub">Nu: ${escapeHtml(currentStreakLabel)}</div>
            </div>
          </div>

          ${viewerId && viewerId !== p.id ? `
            <div class="profile-h2h-box">
              <div class="section-label mb-6">Jij vs. ${escapeHtml(p.shortName)}</div>
              ${h2h ? `
                <div class="profile-h2h-grid">
                  <div>
                    <span class="muted text-xxs">Samen als duo</span>
                    <div><strong>${h2h.together ? `${h2h.together.wins}W-${h2h.together.draws}G-${h2h.together.losses}V` : 'Nog niet'}</strong></div>
                  </div>
                  <div>
                    <span class="muted text-xxs">Tegen elkaar (jouw balans)</span>
                    <div><strong>${h2h.against ? `${h2h.against.wins}W-${h2h.against.draws}G-${h2h.against.losses}V` : 'Nog niet'}</strong></div>
                  </div>
                </div>
              ` : `<div class="muted text-xs">Nog geen onderlinge wedstrijden gespeeld.</div>`}
            </div>
          ` : ''}

          <div class="settings-section-sm">
            <div class="section-label mb-8">Duo's & rivalen</div>
            <div class="profile-rel-list">
              ${st.bestPartner ? `
                <button type="button" class="profile-rel-btn" data-open-player="${escapeHtml(st.bestPartner.player.id)}">
                  <span class="avatar avatar-sm" style="background:${safeHexColor(st.bestPartner.player.avatarColor)}" aria-hidden="true">${initials(st.bestPartner.player.name)}</span>
                  <span class="profile-rel-body">
                    <span class="profile-rel-kicker">Beste partner</span>
                    <strong>${escapeHtml(st.bestPartner.player.name)}</strong>
                    <span class="muted text-xxs">${escapeHtml(formatRelSub(st.bestPartner))}</span>
                  </span>
                  <span class="profile-chevron" aria-hidden="true">›</span>
                </button>
              ` : `<div class="muted text-xs">Nog geen dubbelpartner geregistreerd.</div>`}

              ${st.bestOpponent ? `
                <button type="button" class="profile-rel-btn" data-open-player="${escapeHtml(st.bestOpponent.player.id)}">
                  <span class="avatar avatar-sm" style="background:${safeHexColor(st.bestOpponent.player.avatarColor)}" aria-hidden="true">${initials(st.bestOpponent.player.name)}</span>
                  <span class="profile-rel-body">
                    <span class="profile-rel-kicker">Favoriete tegenstander</span>
                    <strong>${escapeHtml(st.bestOpponent.player.name)}</strong>
                    <span class="muted text-xxs">${escapeHtml(formatRelSub(st.bestOpponent))}</span>
                  </span>
                  <span class="profile-chevron" aria-hidden="true">›</span>
                </button>
              ` : `<div class="muted text-xs">Nog geen zeges tegen een tegenstander.</div>`}

              ${st.nemesis ? `
                <button type="button" class="profile-rel-btn" data-open-player="${escapeHtml(st.nemesis.player.id)}">
                  <span class="avatar avatar-sm" style="background:${safeHexColor(st.nemesis.player.avatarColor)}" aria-hidden="true">${initials(st.nemesis.player.name)}</span>
                  <span class="profile-rel-body">
                    <span class="profile-rel-kicker">Angstgegner</span>
                    <strong>${escapeHtml(st.nemesis.player.name)}</strong>
                    <span class="muted text-xxs">${escapeHtml(formatRelSub(st.nemesis))}</span>
                  </span>
                  <span class="profile-chevron" aria-hidden="true">›</span>
                </button>
              ` : ''}
            </div>
          </div>

          ${st.recentMatches.length > 0 ? `
            <div class="settings-section-sm">
              <div class="section-label mb-8">Laatste ${st.recentMatches.length} wedstrijden</div>
              <div class="recent-match-list">
                ${st.recentMatches.map((rm) => {
                  const oppNames = rm.opponentIds.map((id) => playersMap.get(id)?.shortName || id).join(' & ');
                  const partnerNames = rm.partnerIds.map((id) => playersMap.get(id)?.shortName || id).join(' & ');
                  const badgeCls = rm.outcome === 'W' ? 'is-w' : rm.outcome === 'V' ? 'is-l' : 'is-d';
                  return `
                    <div class="recent-match-row">
                      <span class="form-badge ${badgeCls}" aria-label="${rm.outcome === 'W' ? 'Gewonnen' : rm.outcome === 'V' ? 'Verloren' : 'Gelijkspel'}">${rm.outcome}</span>
                      <div class="recent-match-body">
                        <div class="recent-match-title">vs. ${escapeHtml(oppNames)}</div>
                        <div class="muted text-xxs">${escapeHtml(rm.label)}${partnerNames ? ` · met ${escapeHtml(partnerNames)}` : ''}</div>
                      </div>
                      <strong class="recent-match-score">${escapeHtml(rm.score)}</strong>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          ${awardBadges.length > 0 ? `
            <div class="settings-section-sm">
              <div class="section-label mb-8">Prijzen & awards</div>
              <div class="row-gap-6 wrap">
                ${awardBadges.map((b) => `<span class="tag tag-gold">${escapeHtml(b)}</span>`).join('')}
              </div>
            </div>
          ` : ''}

          ${(st.partnerRows.length > 0 || st.opponentRows.length > 0) ? `
            <details class="breakdown-details mt-10">
              <summary>Alle partners & tegenstanders</summary>
              ${st.partnerRows.length > 0 ? `
                <div class="section-label mt-10 mb-6">Partners</div>
                <div class="profile-details-table">
                  ${st.partnerRows.map((row) => `
                    <button type="button" class="profile-detail-row" data-open-player="${escapeHtml(row.player.id)}">
                      <span class="profile-detail-name">${escapeHtml(row.player.shortName)}</span>
                      <span class="muted text-xs">${row.wins}-${row.draws}-${row.losses}</span>
                      <span class="cell-win text-xs">${row.winPct}%</span>
                      <span class="profile-chevron" aria-hidden="true">›</span>
                    </button>
                  `).join('')}
                </div>
              ` : ''}
              ${st.opponentRows.length > 0 ? `
                <div class="section-label mt-10 mb-6">Tegenstanders (W-G-V)</div>
                <div class="profile-details-table">
                  ${st.opponentRows.map((row) => `
                    <button type="button" class="profile-detail-row" data-open-player="${escapeHtml(row.player.id)}">
                      <span class="profile-detail-name">${escapeHtml(row.player.shortName)}</span>
                      <span class="muted text-xs">${row.wins}-${row.draws}-${row.losses}</span>
                      <span class="cell-win text-xs">${row.winPct}%</span>
                      <span class="profile-chevron" aria-hidden="true">›</span>
                    </button>
                  `).join('')}
                </div>
              ` : ''}
            </details>
          ` : ''}
        </div>
      </div>
    `;
  }

  if (type === 'confirm') {
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="modal-title-confirm">
          <h2 class="card-title mb-6" id="modal-title-confirm">${escapeHtml(payload.title)}</h2>
          <p class="muted mb-16">${escapeHtml(payload.message)}</p>
          <div class="modal-actions">
            <button class="btn btn-outline flex-1" id="btn-close-modal">Annuleer</button>
            <button class="btn ${escapeHtml(payload.confirmTone || 'btn-clay')} flex-1" id="btn-confirm-dialog">${escapeHtml(payload.confirmLabel || 'Bevestigen')}</button>
          </div>
        </div>
      </div>
    `;
  }

  return '';
}
