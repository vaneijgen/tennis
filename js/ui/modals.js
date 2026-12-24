// Pure modal renderers (Score, Award, Add Guest, New Matchday, Settings, Confirm)
import { CONFIG } from '../config.js';
import {
  DEFAULT_PLAYERS,
  FUNNY_AWARDS,
  buildCalendarMonthCells,
  cleanMatchdayLabel,
  formatDutchDate,
  formatDutchMonthYear,
  formatLocalISO,
  formatMatchdayLabel,
  getNextWednesdayISO,
  parseISODate,
} from '../data/defaultData.js';
import {
  evaluateMatchScore,
  formatMatchScore,
  isCompletedSet,
} from '../matchScore.js';
import { computePlayerStats, getHeadToHeadSummary } from '../stats.js';
import { ICONS } from './icons.js';
import {
  escapeHtml,
  getAllStatsMatches,
  getCurrentUser,
  getMatchdaySummary,
  getPlayersMap,
  getSelectedMatchday,
  getUserNotifications,
  initials,
  isAppStandalone,
  isIOSDevice,
  requiresCasualConfirmation,
  safeHexColor,
  safeTennisStatsId,
} from './utils.js';

const DEFAULT_PLAYERS_BY_ID = new Map(DEFAULT_PLAYERS.map((p) => [p.id, p]));

export function renderSetEditor({
  sets,
  activeSetIdx = 0,
  nameA,
  nameB,
  attrPrefix = '',
  showPresets = true,
  allowEmpty = false,
}) {
  const safeSets = Array.isArray(sets) && sets.length > 0
    ? sets
    : [allowEmpty ? { a: null, b: null } : { a: 6, b: 4 }];
  const activeIdx = Math.min(activeSetIdx, safeSets.length - 1);
  const previewSets = safeSets
    .filter((s, idx) => idx === 0 || (s?.a != null || s?.b != null))
    .map((s) => ({ a: s?.a ?? 0, b: s?.b ?? 0 }));
  const firstEmpty = allowEmpty && safeSets[0]?.a == null && safeSets[0]?.b == null;
  const preview = evaluateMatchScore({ sets: previewSets });
  const outcomeLabel = preview.aWon
    ? `Winnaar: ${nameA}`
    : preview.bWon
      ? `Winnaar: ${nameB}`
      : 'Gelijkspel';
  const p = attrPrefix ? `${attrPrefix}-` : '';

  return `
    <div class="score-teams-header">
      <span class="text-green">${escapeHtml(nameA)}</span>
      <span class="muted">vs</span>
      <span class="text-clay text-right">${escapeHtml(nameB)}</span>
    </div>

    <div class="set-editor-list">
      ${safeSets.map((s, idx) => {
        const hasValue = s?.a != null || s?.b != null;
        const done = hasValue && isCompletedSet(s?.a ?? 0, s?.b ?? 0);
        const isActive = idx === activeIdx;
        const displayA = s?.a == null ? '–' : s.a;
        const displayB = s?.b == null ? '–' : s.b;
        const total = (s?.a ?? 0) + (s?.b ?? 0);
        return `
          <div class="set-editor-row ${isActive ? 'active' : ''}" data-${p}select-set="${idx}">
            <div class="set-editor-top">
              <div class="row-gap-6">
                <strong class="text-sm">Set ${idx + 1}</strong>
                ${done
                  ? `<span class="tag tag-green tag-mini">Afgewerkt</span>`
                  : hasValue && total > 0
                    ? `<span class="tag tag-neutral tag-mini">Onafgewerkt</span>`
                    : ''}
              </div>
              ${idx > 0 ? `<button type="button" class="btn-ghost btn-remove-set" data-${p}remove-set="${idx}" aria-label="Verwijder set ${idx + 1}">✕</button>` : ''}
            </div>
            <div class="score-stepper-grid compact">
              <div class="stepper-box compact">
                <div class="stepper-controls compact">
                  <button type="button" class="stepper-btn" data-${p}step-score="a" data-set-idx="${idx}" data-delta="-1" aria-label="Set ${idx + 1} score A verlagen">−</button>
                  <span class="stepper-val ${s?.a == null ? 'is-empty' : ''}">${displayA}</span>
                  <button type="button" class="stepper-btn" data-${p}step-score="a" data-set-idx="${idx}" data-delta="1" aria-label="Set ${idx + 1} score A verhogen">+</button>
                </div>
              </div>
              <div class="muted fw-700">–</div>
              <div class="stepper-box compact">
                <div class="stepper-controls compact">
                  <button type="button" class="stepper-btn" data-${p}step-score="b" data-set-idx="${idx}" data-delta="-1" aria-label="Set ${idx + 1} score B verlagen">−</button>
                  <span class="stepper-val ${s?.b == null ? 'is-empty' : ''}">${displayB}</span>
                  <button type="button" class="stepper-btn" data-${p}step-score="b" data-set-idx="${idx}" data-delta="1" aria-label="Set ${idx + 1} score B verhogen">+</button>
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    ${showPresets ? `
      <div class="muted preset-caption">
        Snelle score voor Set ${activeIdx + 1}
      </div>
      <div class="preset-row mt-6" aria-label="Snelle scores">
        ${[[6, 4], [6, 3], [6, 2], [6, 0], [7, 5], [7, 6], [4, 6], [3, 6]].map(([a, b]) => `
          <button type="button" class="preset-btn" data-${p}preset-score="${a}-${b}">${a}–${b}</button>
        `).join('')}
      </div>
    ` : ''}

    ${safeSets.length < 3 ? `
      <button type="button" class="btn btn-outline btn-sm btn-block mt-10" id="btn-${p}add-set">
        + Set ${safeSets.length + 1} toevoegen (optioneel)
      </button>
    ` : ''}

    ${firstEmpty ? '' : `
      <div class="score-summary-bar">
        <div><strong>${escapeHtml(formatMatchScore({ sets: previewSets }, ', '))}</strong> · ${preview.gamesA}–${preview.gamesB} games · ${preview.setsWonA}–${preview.setsWonB} sets</div>
        <div class="score-outcome">${escapeHtml(outcomeLabel)}</div>
      </div>
    `}
  `;
}

export function renderModal(ui) {
  if (!ui?.modal) return '';
  const playersMap = getPlayersMap(ui.state);
  const { type, payload } = ui.modal;

  if (type === 'score') {
    const m = ui.state.matches.find((x) => x.id === payload.matchId);
    if (!m) return '';
    const namesA = m.teamAIds.map((id) => playersMap.get(id)?.shortName).join(' & ');
    const namesB = m.teamBIds.map((id) => playersMap.get(id)?.shortName).join(' & ');

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-score">
          <div class="section-label">Court ${m.courtNumber}</div>
          <h2 class="card-title mt-2" id="modal-title-score">Uitslag invullen</h2>

          ${renderSetEditor({
            sets: payload.sets,
            activeSetIdx: payload.activeSetIdx ?? 0,
            nameA: namesA,
            nameB: namesB,
          })}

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
    const selectedAwardKey =
      FUNNY_AWARDS.some((a) => a.key === payload?.awardKey)
        ? payload.awardKey
        : FUNNY_AWARDS[0]?.key || '';
    const selectedPlayerId =
      eligiblePlayers.some((p) => p.id === payload?.playerId)
        ? payload.playerId
        : eligiblePlayers[0]?.id || '';
    const noteValue = String(payload?.note || '');

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal modal-award" role="dialog" aria-modal="true" aria-labelledby="modal-title-award">
          <div class="card-header modal-header-sticky">
            <div>
              <div class="section-label">Na de match</div>
              <h2 class="card-title mt-2" id="modal-title-award">Award uitreiken</h2>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="btn-close-modal">Sluiten</button>
          </div>
          <p class="muted text-xs mb-12">Je mag 1 award per speeldag kiezen — kies dus wijs!</p>

          <div class="section-label mb-6">Kies award</div>
          <div class="award-option-list" role="radiogroup" aria-label="Award kiezen">
            ${FUNNY_AWARDS.map((a) => {
              const active = a.key === selectedAwardKey;
              const ptsLabel = a.fantasyPoints >= 0 ? `+${a.fantasyPoints} pt` : `${a.fantasyPoints} pt`;
              const ptsTagCls = a.fantasyPoints >= 0 ? 'tag-green' : 'tag-clay';
              return `
                <button
                  type="button"
                  class="award-option-card ${active ? 'is-selected' : ''}"
                  data-select-award-key="${escapeHtml(a.key)}"
                  role="radio"
                  aria-checked="${active}"
                >
                  <span class="award-option-emoji" aria-hidden="true">${a.emoji}</span>
                  <span class="award-option-body">
                    <strong>${escapeHtml(a.title)}</strong>
                    <span class="muted text-xxs">${escapeHtml(a.description)}</span>
                  </span>
                  <span class="tag ${ptsTagCls} tag-mini">${ptsLabel}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="section-label mt-14 mb-6">Aanwezige speler</div>
          <div class="award-player-grid" role="radiogroup" aria-label="Speler kiezen">
            ${eligiblePlayers.map((p) => {
              const active = p.id === selectedPlayerId;
              return `
                <button
                  type="button"
                  class="award-player-chip ${active ? 'is-selected' : ''}"
                  data-select-award-player="${escapeHtml(p.id)}"
                  role="radio"
                  aria-checked="${active}"
                >
                  <span class="avatar avatar-sm" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
                  <span>${escapeHtml(p.shortName)}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="form-field mt-12">
            <label for="award-note-input">Toelichting (optioneel)</label>
            <input type="text" id="award-note-input" maxlength="140" value="${escapeHtml(noteValue)}" placeholder="bv. dubbele fout op matchpunt" />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline flex-1" id="btn-close-modal-cancel">Annuleer</button>
            <button type="button" class="btn btn-clay flex-2" id="btn-confirm-award">Uitreiken</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'addGuest') {
    const md = getSelectedMatchday(ui);
    const attendingIds = md?.attendingPlayerIds || [];
    const guestPlayers = (ui.state.players || []).filter((p) => p.isReplacement);
    const hasExistingSection = Boolean(md && guestPlayers.length > 0);
    const isFull = attendingIds.length >= 8;

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-guest">
          <div class="guest-modal-header">
            <h2 class="card-title" id="modal-title-guest">Gasten</h2>
            ${md ? `<span class="muted text-xs">${attendingIds.length}/8 aanwezig</span>` : ''}
          </div>

          ${hasExistingSection ? `
            <div class="guest-modal-section">
              <div class="section-label mb-6">Bestaande gasten</div>
              <div class="guest-modal-list">
                ${guestPlayers.map((p) => {
                  const on = attendingIds.includes(p.id);
                  return `
                    <button
                      type="button"
                      class="guest-toggle-link ${on ? 'is-yes' : ''}"
                      data-toggle-attend="${escapeHtml(p.id)}"
                      aria-pressed="${on}"
                    >
                      <span class="attendance-dot ${on ? 'is-yes' : 'is-pending'}" aria-hidden="true"></span>
                      <span>${escapeHtml(p.name)}</span>
                      <span class="chip-pts">${escapeHtml(p.points)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
              ${isFull ? `<p class="muted text-xs mt-8">Er zijn al 8 spelers aanwezig. Tik op een aanwezige gast om te verwijderen.</p>` : ''}
            </div>
            <div class="guest-modal-divider"></div>
          ` : ''}

          <div class="section-label mb-4">${hasExistingSection ? 'Nieuwe gast toevoegen' : 'Gast toevoegen'}</div>
          <p class="muted text-xs mb-10">Punten zijn optioneel (standaard ${CONFIG.DEFAULT_GUEST_POINTS} ptn).</p>
          <div class="form-field">
            <label for="guest-name-input">Naam *</label>
            <input type="text" id="guest-name-input" maxlength="40" placeholder="bv. Pieter Peeters" />
          </div>
          <div class="form-field">
            <label for="guest-pts-input">Punten (optioneel)</label>
            <input type="number" id="guest-pts-input" min="1" max="100" placeholder="${CONFIG.DEFAULT_GUEST_POINTS}" />
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline flex-1" id="btn-close-modal">${hasExistingSection ? 'Klaar' : 'Annuleer'}</button>
            <button type="button" class="btn btn-clay flex-2" id="btn-confirm-add-guest">Toevoegen</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'matchdayPicker') {
    const selectedMd = getSelectedMatchday(ui);
    const todayISO = formatLocalISO();
    const todayParts = parseISODate(todayISO);
    const fallbackParts = parseISODate(selectedMd?.date) || todayParts;
    const viewYear = Number.isInteger(payload?.year) ? payload.year : fallbackParts.year;
    const viewMonth = Number.isInteger(payload?.month) ? payload.month : fallbackParts.month;
    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    const monthTitle = formatDutchMonthYear(viewYear, viewMonth);
    const isCurrentMonth = viewYear === todayParts.year && viewMonth === todayParts.month;

    const mdByDate = new Map();
    for (const m of ui.state.matchdays || []) {
      if (m?.date && !mdByDate.has(m.date)) {
        mdByDate.set(m.date, m);
      }
    }

    const cells = buildCalendarMonthCells(viewYear, viewMonth);
    const candidateDate = payload?.selectedDate && !mdByDate.has(payload.selectedDate)
      ? payload.selectedDate
      : null;

    const monthMatchdays = (ui.state.matchdays || [])
      .filter((m) => m?.date && m.date.startsWith(monthPrefix))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Vind dichtstbijzijnde andere maanden met speeldagen voor snelle navigatie
    const otherMonthKeys = [
      ...new Set(
        (ui.state.matchdays || [])
          .map((m) => m?.date?.slice(0, 7))
          .filter((ym) => ym && ym !== monthPrefix)
      ),
    ].sort((a, b) => b.localeCompare(a));

    const weekdays = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'];

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal modal-calendar" role="dialog" aria-modal="true" aria-labelledby="modal-title-cal">
          <div class="card-header modal-header-sticky">
            <div>
              <div class="section-label">Maandoverzicht</div>
              <h2 class="card-title mt-2" id="modal-title-cal">Kies speeldag</h2>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="btn-close-modal">Sluiten</button>
          </div>

          <div class="cal-header">
            <button type="button" class="cal-nav-btn" id="btn-cal-prev-month" aria-label="Vorige maand">
              ${ICONS.chevronLeft}
            </button>
            <div class="cal-month-title-wrap">
              <div class="cal-month-title">${escapeHtml(monthTitle)}</div>
              ${!isCurrentMonth ? `<button type="button" class="cal-today-btn" id="btn-cal-today">Vandaag</button>` : ''}
            </div>
            <button type="button" class="cal-nav-btn" id="btn-cal-next-month" aria-label="Volgende maand">
              ${ICONS.chevronRight}
            </button>
          </div>

          <div class="cal-weekdays" aria-hidden="true">
            ${weekdays.map((wd, idx) => `<span class="cal-weekday ${idx === 2 ? 'is-usual' : ''}">${wd}</span>`).join('')}
          </div>

          <div class="cal-grid" role="grid" aria-label="Kalender ${escapeHtml(monthTitle)}">
            ${cells.map((cell) => {
              const md = mdByDate.get(cell.iso);
              const summary = md ? getMatchdaySummary(md, ui.state.matches) : null;
              const isSelected = Boolean(md && md.id === selectedMd?.id);
              const isToday = cell.iso === todayISO;
              const isCandidate = Boolean(candidateDate && cell.iso === candidateDate);
              const classes = [
                'cal-day',
                !cell.inMonth ? 'is-outside' : '',
                isToday ? 'is-today' : '',
                md ? `is-has-md is-${summary.kind}` : '',
                isSelected ? 'is-selected' : '',
                isCandidate ? 'is-candidate' : '',
              ].filter(Boolean).join(' ');
              const ariaDetail = md
                ? `${formatMatchdayLabel(cell.iso)}, ${summary.label.toLowerCase()}, ${summary.meta}`
                : `${formatMatchdayLabel(cell.iso)}, geen speeldag`;
              return `
                <button
                  type="button"
                  class="${classes}"
                  data-cal-date="${escapeHtml(cell.iso)}"
                  ${md ? `data-cal-md-id="${escapeHtml(md.id)}"` : ''}
                  aria-label="${escapeHtml(ariaDetail)}"
                  aria-pressed="${isSelected || isCandidate}"
                >
                  <span class="cal-day-num">${cell.day}</span>
                  ${md ? `<span class="cal-day-dot is-${summary.kind}" aria-hidden="true"></span>` : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="cal-legend" aria-hidden="true">
            <span class="cal-legend-item"><span class="cal-legend-dot is-completed"></span>Gespeeld</span>
            <span class="cal-legend-item"><span class="cal-legend-dot is-scheduled"></span>Geloot</span>
            <span class="cal-legend-item"><span class="cal-legend-dot is-open"></span>Open</span>
            <span class="cal-legend-item"><span class="cal-legend-dot is-selected"></span>Actief</span>
          </div>

          ${candidateDate ? `
            <div class="cal-candidate-bar">
              <div>
                <div class="cal-candidate-date">${escapeHtml(formatMatchdayLabel(candidateDate))}</div>
                <div class="muted text-xs">Nog geen speeldag op deze datum.</div>
              </div>
              <button type="button" class="btn btn-green btn-sm" id="btn-cal-start-date" data-start-date="${escapeHtml(candidateDate)}">
                ${ICONS.plus} Starten
              </button>
            </div>
          ` : ''}

          <div class="cal-month-list">
            <div class="section-label mb-8">
              Speeldagen in ${escapeHtml(monthTitle.toLowerCase())}
            </div>
            ${monthMatchdays.length === 0 ? `
              <div class="cal-empty">
                <p class="muted m-0">Geen speeldagen in ${escapeHtml(monthTitle.toLowerCase())}. Tik op een datum hierboven om er één te starten.</p>
                ${otherMonthKeys.length > 0 ? `
                  <div class="cal-jump-row">
                    ${otherMonthKeys.slice(0, 3).map((ym) => {
                      const [yy, mm] = ym.split('-').map(Number);
                      return `<button type="button" class="cal-jump-chip" data-cal-jump="${yy}-${mm - 1}">${escapeHtml(formatDutchMonthYear(yy, mm - 1))}</button>`;
                    }).join('')}
                  </div>
                ` : ''}
              </div>
            ` : `
              <div class="cal-md-items">
                ${monthMatchdays.map((m) => {
                  const s = getMatchdaySummary(m, ui.state.matches);
                  const active = m.id === selectedMd?.id;
                  const tagCls = s.kind === 'completed' ? 'tag-green' : s.kind === 'scheduled' ? 'tag-gold' : 'tag-neutral';
                  return `
                    <button type="button" class="cal-md-row ${active ? 'is-active' : ''}" data-cal-select-md="${escapeHtml(m.id)}">
                      <span class="matchday-status-dot is-${s.kind}" aria-hidden="true"></span>
                      <span class="cal-md-row-body">
                        <strong>${escapeHtml(cleanMatchdayLabel(m.label))}</strong>
                        <span class="muted text-xs">${escapeHtml(s.meta)}</span>
                      </span>
                      <span class="tag ${active ? 'tag-green' : tagCls} tag-mini">${active ? 'Gekozen' : s.label}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            `}
          </div>

          <div class="modal-actions mt-12">
            <button type="button" class="btn btn-green btn-block" id="btn-cal-new-matchday">
              ${ICONS.plus} ${candidateDate ? `Nieuwe speeldag op ${escapeHtml(formatDutchDate(candidateDate))}` : 'Nieuwe speeldag starten'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'newMatchday') {
    const todayISO = formatLocalISO();
    const nextWedISO = getNextWednesdayISO();
    const defaultDate = parseISODate(payload?.initialDate) ? payload.initialDate : nextWedISO;
    const selectedDate = parseISODate(payload?.date) ? payload.date : defaultDate;
    const existing = (ui.state.matchdays || []).find((m) => m.date === selectedDate);
    const previewLabel = formatMatchdayLabel(selectedDate);

    const quickChoices = [
      { label: 'Vandaag', date: todayISO },
      { label: 'Volgende woensdag', date: nextWedISO },
    ].filter((c, i, arr) => arr.findIndex((x) => x.date === c.date) === i);

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-md">
          <div class="section-label">Planning</div>
          <h2 class="card-title mt-2 mb-12" id="modal-title-md">Nieuwe speeldag</h2>

          <div class="quick-date-row" role="group" aria-label="Snelle datumkeuze">
            ${quickChoices.map((c) => `
              <button type="button" class="quick-date-chip ${selectedDate === c.date ? 'active' : ''}" data-quick-md-date="${escapeHtml(c.date)}">
                ${escapeHtml(c.label)}
              </button>
            `).join('')}
          </div>

          <div class="form-field">
            <label for="new-md-date">Datum (elke dag mogelijk)</label>
            <input type="date" id="new-md-date" value="${escapeHtml(selectedDate)}" />
          </div>

          <div class="new-md-preview ${existing ? 'is-existing' : ''}" id="new-md-preview">
            <strong>${escapeHtml(previewLabel)}</strong>
            <span class="muted text-xs">
              ${existing ? 'Deze speeldag bestaat al — bevestigen opent hem.' : 'Spelers kunnen zich meteen aanmelden.'}
            </span>
          </div>

          <p class="muted text-xs mb-14">
            De Fantasy sluit automatisch om 20:00 op de gekozen speeldag (of zodra de eerste uitslag is ingevuld).
          </p>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline flex-1" id="btn-close-modal">Annuleer</button>
            <button type="button" class="btn btn-green flex-2" id="btn-confirm-new-md">
              ${existing ? 'Speeldag openen' : 'Speeldag starten'}
            </button>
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
    const isStandalone = Boolean(ui.isStandalone ?? isAppStandalone());
    const isIOS = Boolean(ui.isIOS ?? isIOSDevice());

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal modal-settings" role="dialog" aria-modal="true" aria-labelledby="modal-title-settings">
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
            <div class="settings-add-guest-grid">
              <input type="text" id="add-sub-name" maxlength="40" placeholder="Naam gast" aria-label="Naam gast" class="inline-input" />
              <input type="number" id="add-sub-pts" min="1" max="100" placeholder="Ptn (10)" aria-label="Punten (optioneel)" class="inline-input pts-input-wide" />
              <button type="button" class="btn btn-green btn-sm settings-add-guest-btn" id="btn-add-sub">Toevoegen</button>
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
                        ${escapeHtml(p.shortName)}${p.isReplacement ? ' <span class="muted text-xxs">(gast)</span>' : ''}
                        <span class="pin-status-dot ${p.hasPin ? 'is-set' : ''}" title="${p.hasPin ? 'PIN ingesteld' : 'Nog geen PIN'}" aria-label="${p.hasPin ? 'PIN ingesteld' : 'Nog geen PIN'}"></span>
                      </span>
                      <div class="admin-player-actions">
                        ${tsId ? `<a href="https://tennisstats.be/speler/${tsId}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-xs" title="Bekijk enkel-klassement op tennisstats.be">Enkel ↗</a>` : ''}
                        <input type="number" value="${p.points}" min="1" max="100" data-edit-pts="${escapeHtml(p.id)}" aria-label="Punten van ${escapeHtml(p.name)}" class="pts-input" />
                        <button type="button" class="btn btn-outline btn-xs" data-reset-pin="${escapeHtml(p.id)}" ${ui.state.mode === 'supabase' ? 'title="PIN-reset verloopt veilig via Supabase SQL Editor"' : ''}>Reset</button>
                        ${p.isReplacement ? `<button type="button" class="btn-ghost admin-delete-btn" data-delete-guest="${escapeHtml(p.id)}" aria-label="Verwijder gast ${escapeHtml(p.name)}" title="Verwijder gast">✕</button>` : ''}
                      </div>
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
              <div class="section-label">App installeren</div>
              <span class="tag ${isStandalone ? 'tag-green' : 'tag-neutral'}">
                ${isStandalone ? 'Geïnstalleerd' : 'Web-app'}
              </span>
            </div>
            ${isStandalone ? `
              <p class="muted text-xs m-0">
                De Beekers staat op je beginscherm en opent als app.
              </p>
            ` : `
              <p class="muted text-xs mb-8">
                Zet De Beekers op je beginscherm voor snelle toegang${isIOS ? ' en maandag-meldingen' : ' als echte app'}.
              </p>
              <button type="button" class="btn btn-green btn-sm btn-with-icon" id="btn-install-app">
                ${ICONS.download} App installeren
              </button>
              ${ui.showInstallHelp ? `
                <div class="install-help-box mt-8" role="region" aria-label="Installatie-instructies">
                  ${isIOS ? `
                    <strong>Op iPhone / iPad (Safari):</strong>
                    <ol>
                      <li>Tik onderaan op het <strong>Deel-icoon</strong> (vierkantje met pijl omhoog).</li>
                      <li>Kies <strong>Zet op beginscherm</strong>.</li>
                      <li>Tik rechtsboven op <strong>Voeg toe</strong>.</li>
                    </ol>
                  ` : `
                    <strong>Op Android / browser:</strong>
                    <ol>
                      <li>Tik rechtsboven in je browser op het menu (<strong>⋮</strong>).</li>
                      <li>Kies <strong>App installeren</strong> of <strong>Toevoegen aan startscherm</strong>.</li>
                    </ol>
                  `}
                </div>
              ` : ''}
            `}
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
      getAllStatsMatches(ui.state),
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
                        <div class="muted text-xxs">${escapeHtml(rm.label)}${rm.isCasual ? ' · Losse enkel' : rm.isSingles ? ' · Enkel' : ''}${partnerNames ? ` · met ${escapeHtml(partnerNames)}` : ''}</div>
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

  if (type === 'casualMatch') {
    const isEdit = Boolean(payload?.id);
    const players = ui.state.players || [];
    const currentUserId = getCurrentUser(ui)?.id || '';
    const playerAId = payload?.playerAId ?? currentUserId;
    const playerBId = payload?.playerBId ?? '';
    const dateVal = parseISODate(payload?.playedAt) ? payload.playedAt : formatLocalISO();
    const nameA = playersMap.get(playerAId)?.shortName || 'Jij';
    const nameB = playerBId ? playersMap.get(playerBId)?.shortName || 'Speler B' : 'Tegenstander';
    const needsConfirm = Boolean(playerAId && playerBId && requiresCasualConfirmation(playersMap, playerAId, playerBId));
    const opponentId = playerAId === currentUserId ? playerBId : playerAId;
    const opponentName = playersMap.get(opponentId)?.shortName || 'de andere speler';

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal modal-casual" role="dialog" aria-modal="true" aria-labelledby="modal-title-casual">
          <div class="card-header modal-header-sticky">
            <div>
              <div class="section-label">Losse enkel · Buiten Fantasy</div>
              <h2 class="card-title mt-2" id="modal-title-casual">${isEdit ? 'Enkel bewerken' : 'Nieuwe enkel'}</h2>
            </div>
            <button type="button" class="btn-ghost modal-close-x" id="btn-close-modal" aria-label="Sluiten">✕</button>
          </div>

          <div class="enkels-form-grid">
            <div class="form-field">
              <label for="casual-player-a">Speler A</label>
              <select id="casual-player-a">
                ${players.map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === playerAId ? 'selected' : ''}>${escapeHtml(p.shortName || String(p.name || '').split(' ')[0])}${p.isReplacement ? ' (gast)' : ''}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label for="casual-player-b">Speler B</label>
              <select id="casual-player-b">
                <option value="" ${!playerBId ? 'selected' : ''}>Kies speler...</option>
                ${players.filter((p) => p.id !== playerAId).map((p) => `<option value="${escapeHtml(p.id)}" ${p.id === playerBId ? 'selected' : ''}>${escapeHtml(p.shortName || String(p.name || '').split(' ')[0])}${p.isReplacement ? ' (gast)' : ''}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="form-field">
            <label for="casual-date-input">Datum</label>
            <input type="date" id="casual-date-input" value="${escapeHtml(dateVal)}" />
          </div>

          ${needsConfirm ? `
            <div class="casual-confirm-hint">
              ${escapeHtml(opponentName)} moet deze score na opslaan nog bevestigen.
            </div>
          ` : ''}

          ${renderSetEditor({
            sets: payload?.sets,
            activeSetIdx: payload?.activeSetIdx ?? Math.max(0, (payload?.sets?.length || 1) - 1),
            nameA,
            nameB,
            attrPrefix: 'casual',
            showPresets: false,
            allowEmpty: true,
          })}

          <div class="modal-actions mt-12">
            <button type="button" class="btn btn-outline flex-1" id="btn-close-modal-cancel">Annuleer</button>
            <button type="button" class="btn btn-green flex-2" id="btn-confirm-casual-match">${isEdit ? 'Opslaan' : 'Toevoegen'}</button>
          </div>
          ${isEdit ? `
            <button type="button" class="btn-ghost modal-delete-link" data-delete-casual="${escapeHtml(payload.id)}">
              Enkel verwijderen
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  if (type === 'interclubMatch') {
    const isEdit = Boolean(payload?.id);
    const dateVal = parseISODate(payload?.date) ? payload.date : formatLocalISO();
    const timeVal = String(payload?.time || '19:00');
    const venueVal = payload?.venue === 'away' ? 'away' : 'home';
    const opponentVal = String(payload?.opponent || '');
    const locationVal = String(payload?.location || '');
    const scoreVal = String(payload?.score || '');

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-interclub">
          <div class="card-header modal-header-sticky">
            <div>
              <div class="section-label">Heren 35 - 3</div>
              <h2 class="card-title mt-2" id="modal-title-interclub">${isEdit ? 'Ontmoeting bewerken' : 'Nieuwe ontmoeting'}</h2>
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="btn-close-modal">Sluiten</button>
          </div>

          <div class="form-field">
            <label for="ic-opponent-input">Tegenstander *</label>
            <input type="text" id="ic-opponent-input" maxlength="60" value="${escapeHtml(opponentVal)}" placeholder="bv. TC Peer" />
          </div>

          <div class="interclub-form-grid">
            <div class="form-field">
              <label for="ic-date-input">Datum *</label>
              <input type="date" id="ic-date-input" value="${escapeHtml(dateVal)}" />
            </div>
            <div class="form-field">
              <label for="ic-time-input">Uur</label>
              <input type="time" id="ic-time-input" value="${escapeHtml(timeVal)}" />
            </div>
          </div>

          <div class="form-field">
            <label>Thuis of uit</label>
            <div class="theme-toggle theme-toggle-2" role="group" aria-label="Thuis of uit kiezen">
              <button type="button" class="theme-btn ${venueVal === 'home' ? 'active' : ''}" data-ic-venue="home" aria-pressed="${venueVal === 'home'}">Thuis</button>
              <button type="button" class="theme-btn ${venueVal === 'away' ? 'active' : ''}" data-ic-venue="away" aria-pressed="${venueVal === 'away'}">Uit</button>
            </div>
          </div>

          <div class="form-field">
            <label for="ic-location-input">Locatie / opmerking (optioneel)</label>
            <input type="text" id="ic-location-input" maxlength="100" value="${escapeHtml(locationVal)}" placeholder="bv. Gravel buiten · samenkomst 18:30" />
          </div>

          <div class="form-field">
            <label for="ic-score-input">Uitslag (optioneel)</label>
            <input type="text" id="ic-score-input" maxlength="20" value="${escapeHtml(scoreVal)}" placeholder="bv. 4-2" />
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn-outline flex-1" id="btn-close-modal-cancel">Annuleer</button>
            <button type="button" class="btn btn-green flex-2" id="btn-confirm-interclub">${isEdit ? 'Opslaan' : 'Toevoegen'}</button>
          </div>
          ${isEdit ? `
            <button type="button" class="btn-ghost modal-delete-link" data-delete-interclub="${escapeHtml(payload.id)}">
              Ontmoeting verwijderen
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  if (type === 'notifications') {
    const user = getCurrentUser(ui);
    const notifs = getUserNotifications(ui.state, user?.id);
    const badgeLabel =
      notifs.total === 0
        ? ''
        : notifs.casual.length === notifs.total
          ? `${notifs.total} te bevestigen`
          : `${notifs.total} openstaand`;

    return `
      <div class="modal-backdrop modal-backdrop--top" id="modal-backdrop">
        <div class="modal modal-notifications" role="dialog" aria-modal="true" aria-labelledby="modal-title-notifications">
          <div class="guest-modal-header">
            <h2 class="card-title" id="modal-title-notifications">Meldingen</h2>
            ${badgeLabel ? `<span class="muted text-xs">${badgeLabel}</span>` : ''}
          </div>
          ${notifs.total === 0 ? `
            <p class="muted m-0">Geen openstaande meldingen.</p>
          ` : `
            <div class="notif-list">
              ${notifs.casual.map((cm) => {
                const pA = playersMap.get(cm.playerAId);
                const pB = playersMap.get(cm.playerBId);
                const scoreText = formatMatchScore(cm, ', ');
                const submitterName = playersMap.get(cm.createdBy)?.shortName || 'Je tegenstander';
                const dateLabel = cleanMatchdayLabel(formatMatchdayLabel(cm.playedAt));
                return `
                  <div class="notif-item">
                    <div class="notif-item-copy">
                      <strong>${escapeHtml(pA?.shortName || '?')} vs ${escapeHtml(pB?.shortName || '?')} · ${escapeHtml(scoreText)}</strong>
                      <span class="muted text-xs">${escapeHtml(submitterName)} gaf deze uitslag door (${escapeHtml(dateLabel)})</span>
                    </div>
                    <div class="notif-item-actions">
                      <button type="button" class="btn btn-green btn-sm" data-confirm-casual="${escapeHtml(cm.id)}">Bevestig</button>
                      <button type="button" class="btn btn-outline btn-sm" data-edit-casual="${escapeHtml(cm.id)}">Aanpassen</button>
                    </div>
                  </div>
                `;
              }).join('')}
              ${notifs.awards.map((md) => `
                <div class="notif-item">
                  <div class="notif-item-copy">
                    <strong>Award van de avond kiezen</strong>
                    <span class="muted text-xs">${escapeHtml(cleanMatchdayLabel(md.label))} · alle uitslagen zijn ingevuld</span>
                  </div>
                  <div class="notif-item-actions">
                    <button type="button" class="btn btn-green btn-sm" data-notif-go-award="${escapeHtml(md.id)}">Kies award</button>
                  </div>
                </div>
              `).join('')}
              ${notifs.fantasy.map((md) => `
                <div class="notif-item">
                  <div class="notif-item-copy">
                    <strong>Fantasy-ploeg invullen</strong>
                    <span class="muted text-xs">${escapeHtml(cleanMatchdayLabel(md.label))} · loting staat klaar</span>
                  </div>
                  <div class="notif-item-actions">
                    <button type="button" class="btn btn-gold btn-sm" data-notif-go-fantasy="${escapeHtml(md.id)}">Kies ploeg</button>
                  </div>
                </div>
              `).join('')}
              ${notifs.rsvp.map((md) => `
                <div class="notif-item">
                  <div class="notif-item-copy">
                    <strong>Speel je mee?</strong>
                    <span class="muted text-xs">${escapeHtml(cleanMatchdayLabel(md.label))} · geef je aanwezigheid door</span>
                  </div>
                  <div class="notif-item-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-notif-go-rsvp="${escapeHtml(md.id)}">Geef door</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
          <div class="modal-actions">
            <button type="button" class="btn btn-outline flex-1" id="btn-close-modal">Sluit</button>
          </div>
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
