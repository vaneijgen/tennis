// Pure view renderers for Login, Woensdag, Fantasy, Stand & Stats tabs
import { CONFIG } from '../config.js';
import {
  FANTASY_RULES,
  FUNNY_AWARDS,
  cleanMatchdayLabel,
  formatLocalISO,
  formatMatchdayLabel,
  parseISODate,
} from '../data/defaultData.js';
import {
  buildFantasyLeaderboard,
  calculateManagerMatchdayScore,
  calculateMatchdayPlayerScores,
  computeFantasyScout,
  getFantasyBudget,
  getFantasyDeadlineLabel,
  hasFantasyDraft,
  isFantasyClosed,
  validateFantasyPick,
} from '../fantasy.js';
import { evaluateMatchScore, formatMatchScore } from '../matchScore.js';
import { computeFunnyHighlights, computePlayerStats } from '../stats.js';
import { ICONS, ICONS_FILLED } from './icons.js';
import {
  canUserConfirmCasualMatch,
  casualToMatchShape,
  escapeHtml,
  getAllStatsMatches,
  getCurrentUser,
  getMatchdaySummary,
  getPlayersMap,
  getSelectedMatchday,
  initials,
  isCasualConfirmed,
  isDoublesMatch,
  isSinglesMatch,
  safeHexColor,
} from './utils.js';

export function renderLoginScreen(ui) {
  const playersMap = getPlayersMap(ui.state);
  const corePlayers = ui.state.players.filter((p) => !p.isReplacement);
  const guests = ui.state.players.filter((p) => p.isReplacement);

  if (ui.pinPlayerId) {
    const p = playersMap.get(ui.pinPlayerId);
    const isFirstTime = !p.hasPin;
    const isLocked = Date.now() < ui.pinLockedUntil;
    const lockSecs = Math.max(0, Math.ceil((ui.pinLockedUntil - Date.now()) / 1000));

    let promptText = 'Voer je 4-cijferige pincode in.';
    if (isFirstTime) {
      promptText = ui.pinSetupFirst
        ? 'Bevestig je nieuwe pincode.'
        : 'Eerste keer — kies een 4-cijferige pincode.';
    }

    return `
      <div class="login-page">
        <div class="login-hero">
          <img src="./assets/logo-beekers.png" alt="De Beekers" class="login-logo" />
        </div>
        <div class="login-box">
          <div class="pin-header">
            <div class="avatar avatar-lg pin-avatar" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</div>
            <h2 class="title-lg">${escapeHtml(p.name)}</h2>
            <p class="muted mt-4">${promptText}</p>
          </div>

          <div class="pin-dots" aria-label="${ui.pinBuffer.length} van 4 cijfers ingevuld">
            ${[0, 1, 2, 3].map((i) => `<div class="pin-dot ${i < ui.pinBuffer.length ? 'filled' : ''}"></div>`).join('')}
          </div>
          <div class="pin-error" role="alert">
            ${isLocked ? `Te veel foute pogingen. Wacht ${lockSecs}s.` : escapeHtml(ui.pinError)}
          </div>

          <div class="pin-pad">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="pin-key" data-pin-digit="${n}" ${isLocked ? 'disabled' : ''}>${n}</button>`).join('')}
            <button class="pin-key pin-key-action" id="btn-pin-back">Terug</button>
            <button class="pin-key" data-pin-digit="0" ${isLocked ? 'disabled' : ''}>0</button>
            <button class="pin-key pin-key-action" id="btn-pin-del" aria-label="Wis cijfer">Wis</button>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="login-page">
      <div class="login-hero login-hero-compact">
        <img src="./assets/logo-beekers.png" alt="De Beekers" class="login-logo login-logo-compact" />
        <div class="login-hero-text">
          <h1 class="login-title">DE BEEKERS</h1>
          <p>${escapeHtml(CONFIG.APP_SUBTITLE)}</p>
        </div>
      </div>
      <div class="login-box login-box-compact">
        <div class="login-box-head">
          <div>
            <div class="section-label">Aanmelden</div>
            <h2 class="title-lg mt-2">Wie ben jij?</h2>
          </div>
          <span class="tag tag-green tag-mini">${corePlayers.length} spelers</span>
        </div>

        <div class="player-grid player-grid-compact">
          ${corePlayers.map((p) => `
            <button type="button" class="player-tile player-tile-compact" data-login-player="${escapeHtml(p.id)}">
              <span class="avatar avatar-sm" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
              <div class="player-tile-info">
                <div class="player-tile-name">${escapeHtml(p.name)}</div>
                <div class="player-tile-meta">${p.points} ptn</div>
              </div>
            </button>
          `).join('')}
        </div>

        ${guests.length > 0 ? `
          <div class="login-guests-section">
            <button
              type="button"
              class="login-guests-toggle"
              id="btn-toggle-login-guests"
              aria-expanded="${Boolean(ui.loginGuestsOpen)}"
              aria-controls="login-guests-panel"
            >
              <span class="login-guests-toggle-left">
                <span class="section-label">Gast</span>
                <span class="tag tag-clay tag-mini">${guests.length}</span>
              </span>
              <span class="login-guests-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
            </button>
            ${ui.loginGuestsOpen ? `
              <div class="player-grid player-grid-compact mt-8" id="login-guests-panel">
                ${guests.map((p) => `
                  <button type="button" class="player-tile player-tile-compact player-tile-guest" data-login-player="${escapeHtml(p.id)}">
                    <span class="avatar avatar-sm" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
                    <div class="player-tile-info">
                      <div class="player-tile-name">${escapeHtml(p.name)}</div>
                      <div class="player-tile-meta">Gast · ${p.points} ptn</div>
                    </div>
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

export function renderCourtCard(m, playersMap, ui, isSwapMode = false) {
  const teamA = (m.teamAIds || []).map((id) => playersMap.get(id)).filter(Boolean);
  const teamB = (m.teamBIds || []).map((id) => playersMap.get(id)).filter(Boolean);
  const isSingles = teamA.length === 1 && teamB.length === 1;
  const typeLabel = isSingles ? 'Enkel' : 'Dubbel';
  const diff = Math.abs((m.teamARating || 0) - (m.teamBRating || 0));
  const courtHeader = `Court ${m.courtNumber} · ${typeLabel}`;
  const courtArena =
    m.courtNumber === 1 ? 'Philippe-Chatrier' : 'Suzanne-Lenglen';

  const scoreEval = m.completed ? evaluateMatchScore(m) : null;
  const aWon = Boolean(scoreEval?.aWon);
  const bWon = Boolean(scoreEval?.bWon);

  const renderPlayerRow = (p) => {
    const selected = isSwapMode && ui.swapFirstPlayerId === p.id;
    if (isSwapMode) {
      return `
        <button type="button" class="court-player-row swap-clickable ${selected ? 'swap-selected' : ''}" data-swap-player="${escapeHtml(p.id)}" data-swap-round="${m.roundNumber}">
          <span class="court-player-name">${escapeHtml(p.shortName)}</span>
          <span class="court-player-pts">${p.points}</span>
        </button>
      `;
    }
    return `
      <button type="button" class="court-player-row court-player-link" data-open-player="${escapeHtml(p.id)}" aria-label="Bekijk profiel van ${escapeHtml(p.name)}">
        <span class="court-player-name">${escapeHtml(p.shortName)}</span>
        <span class="court-player-pts">${p.points}</span>
      </button>
    `;
  };

  return `
    <div class="court-card">
      <div class="court-lines">
        <div class="court-top">
          <div class="court-heading">
            <div class="court-heading-row">
              <span class="court-name">${courtHeader}</span>
              <span class="court-diff" aria-label="Delta ${diff}">Δ ${diff}</span>
            </div>
            <div class="court-arena">${courtArena}</div>
          </div>
        </div>

        <div class="court-teams">
          <div class="court-team ${aWon ? 'winner' : ''}">
            ${teamA.map(renderPlayerRow).join('')}
          </div>

          <div class="court-vs">
            <button type="button" class="court-vs-btn" data-edit-score="${escapeHtml(m.id)}" aria-label="${m.completed ? 'Score aanpassen' : 'Uitslag invullen'}">
              ${m.completed
                ? scoreEval.sets.length > 1
                  ? `<span class="score-pill score-pill-multi">${scoreEval.sets.map((s) => `<span>${s.a}–${s.b}</span>`).join('')}</span>`
                  : `<span class="score-pill">${scoreEval.sets[0].a} – ${scoreEval.sets[0].b}</span>`
                : `<span class="vs-pill">VS</span>`}
            </button>
          </div>

          <div class="court-team ${bWon ? 'winner' : ''}">
            ${teamB.map(renderPlayerRow).join('')}
          </div>
        </div>

        ${m.completed ? '' : `
          <div class="court-footer">
            <button type="button" class="btn-court" data-edit-score="${escapeHtml(m.id)}">
              Uitslag invullen
            </button>
          </div>
        `}
      </div>
    </div>
  `;
}

function renderMatchdayControl(ui, md, { showToolbar = true } = {}) {
  const sortedMatchdaysAsc = [...(ui.state.matchdays || [])].sort((a, b) =>
    String(a.date || '').localeCompare(String(b.date || ''))
  );
  const currentIdxAsc = md ? sortedMatchdaysAsc.findIndex((m) => m.id === md.id) : -1;
  const prevMd = currentIdxAsc > 0 ? sortedMatchdaysAsc[currentIdxAsc - 1] : null;
  const nextMd =
    currentIdxAsc >= 0 && currentIdxAsc < sortedMatchdaysAsc.length - 1
      ? sortedMatchdaysAsc[currentIdxAsc + 1]
      : null;
  const summary = getMatchdaySummary(md, ui.state.matches);
  const todayISO = formatLocalISO();
  const isClosed =
    !md ||
    md.status === 'completed' ||
    summary.kind === 'completed' ||
    (Boolean(md.date) && md.date < todayISO);
  const dateLabel = md ? cleanMatchdayLabel(md.label) : 'Geen speeldag';
  const totalMatchdays = sortedMatchdaysAsc.length;
  const matchdayCountText =
    totalMatchdays === 1 ? 'Maandoverzicht · 1 dag' : `Maandoverzicht · ${totalMatchdays} dagen`;

  return `
    <div class="matchday-control">
      <div class="matchday-switcher">
        <button
          type="button"
          class="matchday-nav-btn"
          id="btn-prev-matchday"
          ${prevMd ? `data-step-matchday="${escapeHtml(prevMd.id)}"` : 'disabled'}
          aria-label="${prevMd ? `Vorige speeldag: ${escapeHtml(cleanMatchdayLabel(prevMd.label))}` : 'Geen eerdere speeldag'}"
        >
          ${ICONS.chevronLeft}
        </button>

        <button
          type="button"
          class="matchday-trigger"
          id="btn-open-matchday-picker"
          aria-haspopup="dialog"
          aria-expanded="${ui.modal?.type === 'matchdayPicker'}"
          aria-label="Kies speeldag (${escapeHtml(dateLabel)}, ${isClosed ? 'gesloten' : 'open'})"
        >
          <span class="matchday-trigger-icon ${isClosed ? 'is-closed' : 'is-open'}" aria-hidden="true">${ICONS.calendar}</span>
          <span class="matchday-trigger-title ${isClosed ? 'is-closed' : 'is-open'}">${escapeHtml(dateLabel)}</span>
          <span class="matchday-trigger-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
        </button>

        <button
          type="button"
          class="matchday-nav-btn"
          id="btn-next-matchday"
          ${nextMd ? `data-step-matchday="${escapeHtml(nextMd.id)}"` : 'disabled'}
          aria-label="${nextMd ? `Volgende speeldag: ${escapeHtml(cleanMatchdayLabel(nextMd.label))}` : 'Geen latere speeldag'}"
        >
          ${ICONS.chevronRight}
        </button>
      </div>

      ${showToolbar ? `
        <div class="matchday-toolbar">
          <button type="button" class="matchday-overview-link" id="btn-open-matchday-overview">
            ${matchdayCountText}
          </button>
          <button type="button" class="btn btn-green btn-sm matchday-new-btn" id="btn-new-matchday">
            ${ICONS.plus} Nieuwe speeldag
          </button>
        </div>
      ` : ''}
    </div>
  `;
}

export function renderWoensdagTab(ui) {
  const md = getSelectedMatchday(ui);
  const user = getCurrentUser(ui);
  const playersMap = getPlayersMap(ui.state);
  const corePlayers = ui.state.players.filter((p) => !p.isReplacement);
  const guestPlayers = ui.state.players.filter((p) => p.isReplacement);

  const dayMatches = md ? ui.state.matches.filter((m) => m.matchdayId === md.id) : [];
  const rounds = [...new Set(dayMatches.map((m) => m.roundNumber))].sort((a, b) => a - b);
  const dayAwards = md ? ui.state.awards.filter((a) => a.matchdayId === md.id) : [];
  const hasAnyScore = dayMatches.some((m) => m.completed);

  const rsvpMap = md?.rsvp || {};
  const myStatus = rsvpMap[user.id] || (md?.attendingPlayerIds.includes(user.id) ? 'yes' : null);
  const attendingIds = md?.attendingPlayerIds || [];
  const attendingCount = attendingIds.length;
  const canShuffle = [4, 6, 8].includes(attendingCount);
  const presentPlayers = md
    ? [
        ...corePlayers.filter((p) => attendingIds.includes(p.id)),
        ...guestPlayers.filter((p) => attendingIds.includes(p.id)),
      ]
    : [];
  const absentPlayers = md
    ? corePlayers.filter((p) => rsvpMap[p.id] === 'no' && !attendingIds.includes(p.id))
    : [];
  const pendingPlayers = md
    ? corePlayers.filter((p) => !attendingIds.includes(p.id) && rsvpMap[p.id] !== 'no')
    : [];

  const isDrafted = rounds.length > 0;
  const presenceExpanded = !isDrafted || ui.expandedPresenceMatchdayId === md?.id;
  const myStatusLabel =
    myStatus === 'yes' ? 'Aanwezig' : myStatus === 'no' ? 'Afwezig' : 'Onbevestigd';
  const myStatusDotClass =
    myStatus === 'yes' ? 'is-yes' : myStatus === 'no' ? 'is-no' : 'is-pending';

  const rsvpCardHtml = md
    ? myStatus === 'yes'
      ? `
    <section class="rsvp-card is-confirmed-yes" aria-label="Jouw deelname is doorgegeven">
      <div class="rsvp-confirmed-info">
        <span class="rsvp-confirmed-icon" aria-hidden="true">${ICONS.check}</span>
        <div class="rsvp-confirmed-text">
          <span class="rsvp-confirmed-title">Aanwezig doorgegeven</span>
          <span class="rsvp-confirmed-sub">${escapeHtml(cleanMatchdayLabel(md.label))}</span>
        </div>
      </div>
      <button type="button" class="rsvp-btn-cancel" data-my-rsvp="no" aria-label="Toch afwezig doorgeven">
        Toch niet
      </button>
    </section>
  `
      : `
    <section class="rsvp-card">
      <div>
        <div class="section-label">Jouw deelname</div>
        <div class="rsvp-prompt">
          Speel je mee op ${escapeHtml(cleanMatchdayLabel(md.label).toLowerCase())}?
        </div>
        <div class="muted text-xs mt-2">
          Zodra 8 spelers aanwezig zijn, start de loting automatisch.
        </div>
      </div>
      <div class="rsvp-toggle" role="group" aria-label="Aanwezigheid bevestigen">
        <button class="rsvp-btn ${myStatus === 'yes' ? 'active-yes' : ''}" data-my-rsvp="yes">Aanwezig</button>
        <button class="rsvp-btn ${myStatus === 'no' ? 'active-no' : ''}" data-my-rsvp="no">Afwezig</button>
      </div>
    </section>
  `
    : '';

  const attendanceCardHtml = md ? `
    <section class="card attendance-card">
      <div class="attendance-header">
        <div class="attendance-header-left">
          <span class="section-label">Aanwezigheid</span>
          <span class="attendance-count">${attendingCount}/8</span>
          ${canShuffle ? `
            <span class="tag tag-green tag-mini">
              ${attendingCount === 8
                ? 'Compleet'
                : attendingCount === 6
                  ? 'dubbel + enkel'
                  : '1 dubbel'}
            </span>
          ` : ''}
        </div>
        <button
          type="button"
          class="guest-add-link"
          id="btn-open-guest-modal"
          aria-label="Gast toevoegen of kiezen"
          title="Bestaande gast kiezen of nieuwe toevoegen"
        >+ Gast${guestPlayers.length > 0 ? ` <span class="guest-count-hint">(${guestPlayers.length})</span>` : ''}</button>
      </div>

      <div class="attendance-summary">
        <div class="attendance-row">
          <span class="attendance-status-icon is-yes" role="img" aria-label="Aanwezig" title="Aanwezig">
            ${ICONS.check}
          </span>
          <div class="attendance-names">
            ${presentPlayers.length === 0
              ? `<span class="attendance-empty">Nog niemand</span>`
              : presentPlayers.map((p, idx) => `
                <button
                  type="button"
                  class="attendance-name is-yes"
                  data-toggle-attend="${escapeHtml(p.id)}"
                  aria-pressed="true"
                  aria-label="${escapeHtml(p.name)} op afwezig zetten"
                >${escapeHtml(p.shortName)}${p.isReplacement ? ` <span class="attendance-guest-tag">(gast)</span>` : ''}</button>${idx < presentPlayers.length - 1 ? '<span class="attendance-sep" aria-hidden="true">, </span>' : ''}
              `).join('')}
          </div>
        </div>

        ${absentPlayers.length > 0 ? `
          <div class="attendance-row">
            <span class="attendance-status-icon is-no" role="img" aria-label="Afwezig" title="Afwezig">
              ${ICONS.x}
            </span>
            <div class="attendance-names">
              ${absentPlayers.map((p, idx) => `
                <button
                  type="button"
                  class="attendance-name is-no"
                  data-toggle-attend="${escapeHtml(p.id)}"
                  aria-pressed="false"
                  aria-label="${escapeHtml(p.name)} op aanwezig zetten"
                >${escapeHtml(p.shortName)}</button>${idx < absentPlayers.length - 1 ? '<span class="attendance-sep" aria-hidden="true">, </span>' : ''}
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${pendingPlayers.length > 0 ? `
          <div class="attendance-row">
            <span class="attendance-label">
              <span class="attendance-dot is-pending" aria-hidden="true"></span>
              Wachten
            </span>
            <div class="attendance-names">
              ${pendingPlayers.map((p, idx) => `
                <button
                  type="button"
                  class="attendance-name is-pending"
                  data-toggle-attend="${escapeHtml(p.id)}"
                  aria-pressed="false"
                  aria-label="${escapeHtml(p.name)} op aanwezig zetten"
                >${escapeHtml(p.shortName)}</button>${idx < pendingPlayers.length - 1 ? '<span class="attendance-sep" aria-hidden="true">, </span>' : ''}
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    </section>
  ` : '';

  const pendingMyCasualConfirmations = (ui.state.casualMatches || []).filter((cm) =>
    canUserConfirmCasualMatch(cm, user.id)
  );
  const pendingCasualBannerHtml = pendingMyCasualConfirmations.length > 0 ? `
    <section class="card casual-confirm-banner" aria-label="Scores om te bevestigen">
      <div class="section-label">Bevestig losse enkel</div>
      <div class="casual-confirm-list">
        ${pendingMyCasualConfirmations.map((cm) => {
          const pA = playersMap.get(cm.playerAId);
          const pB = playersMap.get(cm.playerBId);
          const scoreText = formatMatchScore(cm, ', ');
          const submitterName = playersMap.get(cm.createdBy)?.shortName || 'Je tegenstander';
          return `
            <div class="casual-confirm-item">
              <div class="casual-confirm-copy">
                <strong>${escapeHtml(pA?.shortName || '?')} vs ${escapeHtml(pB?.shortName || '?')} · ${escapeHtml(scoreText)}</strong>
                <span class="muted text-xs">${escapeHtml(submitterName)} gaf deze uitslag door (${escapeHtml(cleanMatchdayLabel(formatMatchdayLabel(cm.playedAt)))})</span>
              </div>
              <div class="casual-confirm-actions">
                <button type="button" class="btn btn-green btn-sm" data-confirm-casual="${escapeHtml(cm.id)}">Bevestig</button>
                <button type="button" class="btn btn-outline btn-sm" data-edit-casual="${escapeHtml(cm.id)}">Aanpassen</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  ` : '';

  const allScoresCompleted = dayMatches.length > 0 && dayMatches.every((m) => m.completed);
  const myAwardVote = dayAwards.find((a) => a.awardedBy === user.id);
  const showAwardReminder = Boolean(
    md && allScoresCompleted && md.attendingPlayerIds.includes(user.id) && !myAwardVote
  );
  const awardReminderBannerHtml = showAwardReminder ? `
    <section class="card award-reminder-banner" role="status" aria-label="Award van de avond kiezen">
      <div class="casual-confirm-item">
        <div class="casual-confirm-copy">
          <div class="section-label">Award van de avond</div>
          <strong>Alle uitslagen zijn ingevuld — kies jouw award!</strong>
        </div>
        <button type="button" class="btn btn-green btn-sm" data-open-award-modal="true">
          Kies award
        </button>
      </div>
    </section>
  ` : '';

  return `
    ${renderMatchdayControl(ui, md, { showToolbar: true })}
    ${pendingCasualBannerHtml}
    ${awardReminderBannerHtml}

    ${md ? `
      ${isDrafted ? `
        <div class="presence-collapsible ${presenceExpanded ? 'is-expanded' : ''}">
          <div class="presence-toggle-row ${myStatus === 'yes' ? 'is-confirmed-yes' : ''}">
            <button
              type="button"
              class="presence-toggle-bar"
              id="btn-toggle-presence-details"
              aria-expanded="${presenceExpanded}"
              aria-controls="presence-details-panel"
            >
              <span class="presence-toggle-summary">
                ${myStatus === 'yes'
                  ? `<span class="rsvp-confirmed-icon is-mini" aria-hidden="true">${ICONS.check}</span>
                     <span class="presence-toggle-label"><strong>Aanwezigheden</strong></span>`
                  : `<span class="attendance-dot ${myStatusDotClass}" aria-hidden="true"></span>
                     <span class="presence-toggle-label">Jij: <strong>${myStatusLabel}</strong></span>`}
                <span class="presence-toggle-sep" aria-hidden="true">·</span>
                <span class="presence-toggle-count"><strong>${attendingCount}/8</strong></span>
              </span>
              <span class="presence-toggle-action">
                <span>${presenceExpanded ? 'Verberg' : 'Deelname'}</span>
                <span class="presence-toggle-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
              </span>
            </button>
            ${myStatus === 'yes' && !presenceExpanded ? `
              <button type="button" class="rsvp-btn-cancel is-inline" data-my-rsvp="no" aria-label="Toch afwezig doorgeven">
                Toch niet
              </button>
            ` : ''}
          </div>
          ${presenceExpanded ? `
            <div class="presence-details-panel" id="presence-details-panel">
              ${rsvpCardHtml}
              ${attendanceCardHtml}
            </div>
          ` : ''}
        </div>
      ` : `
        ${rsvpCardHtml}
        ${attendanceCardHtml}
      `}

      ${rounds.length === 0 ? `
        <section class="card empty-card">
          <h3 class="card-title">Wachten op de loting</h3>
          <p class="muted mt-6">
            ${attendingCount === 8
              ? 'Alle 8 spelers zijn bevestigd.'
              : attendingCount === 6
                ? 'Met 6 aanwezige spelers kan je 2 wedstrijden voorstellen (1 dubbel en 1 enkel).'
                : attendingCount === 4
                  ? 'Met 4 aanwezige spelers kan je 1 dubbelwedstrijd voorstellen.'
                  : `De loting start automatisch bij 8 spelers (nu ${attendingCount}/8). Bij 4 of 6 spelers kan je ook handmatig een voorstel maken.`}
          </p>
          ${canShuffle ? `
            <button class="btn btn-clay mt-14" id="btn-shuffle-round-1">
              ${attendingCount === 8
                ? 'Loting starten'
                : attendingCount === 6
                  ? 'Stel dubbel & enkel voor'
                  : 'Stel 1 dubbel voor'}
            </button>
          ` : ''}
        </section>
      ` : `
        ${rounds.map((roundNum) => {
          const roundMatches = dayMatches
            .filter((m) => m.roundNumber === roundNum)
            .sort((a, b) => a.courtNumber - b.courtNumber);
          const roundDoneCount = roundMatches.filter((m) => m.completed).length;
          const isSwapMode = ui.swapRoundNumber === roundNum;

          return `
            <div class="stack-10">
              <div class="round-header">
                <div class="row-gap-6">
                  <div class="section-label">Ronde ${roundNum}</div>
                  ${roundDoneCount === roundMatches.length && roundMatches.length > 0
                    ? `<span class="tag tag-green tag-mini">Compleet</span>`
                    : roundDoneCount > 0
                      ? `<span class="tag tag-neutral tag-mini">${roundDoneCount}/${roundMatches.length} gespeeld</span>`
                      : ''}
                </div>
                <div class="row-gap-6">
                  <button class="btn ${isSwapMode ? 'btn-clay' : 'btn-outline'} btn-sm" data-toggle-swap="${roundNum}">
                    ${ICONS.swap} ${isSwapMode ? 'Klaar' : 'Wissel'}
                  </button>
                  <button class="btn btn-outline btn-sm" data-reshuffle-round="${roundNum}" ${!canShuffle ? 'disabled' : ''}>
                    Herloot
                  </button>
                </div>
              </div>
              ${isSwapMode ? `
                <div class="tag tag-gold swap-banner">
                  ${ui.swapFirstPlayerId
                    ? `Kies de 2e speler om te ruilen met ${escapeHtml(playersMap.get(ui.swapFirstPlayerId)?.shortName || '')}`
                    : 'Tik op 2 spelers op de courts om ze te wisselen.'}
                </div>
              ` : ''}
              ${roundMatches.map((m) => renderCourtCard(m, playersMap, ui, isSwapMode)).join('')}
            </div>
          `;
        }).join('')}

        <div class="action-bar">
          <button class="btn btn-outline btn-sm" id="btn-shuffle-next-round" ${!canShuffle ? 'disabled' : ''}>
            + Ronde ${rounds[rounds.length - 1] + 1}
          </button>
          <button class="btn btn-green btn-sm ml-auto" id="btn-share-draw">
            ${ICONS.share} Deel loting
          </button>
          ${hasAnyScore ? `
            <button class="btn btn-outline btn-sm" id="btn-share-recap">
              Deel uitslagen
            </button>
          ` : ''}
        </div>
      `}

      <section class="card">
        <div class="card-header">
          <div>
            <div class="section-label">Na de match</div>
            <h2 class="card-title">Awards van de avond</h2>
          </div>
          ${(() => {
            const isPresent = md.attendingPlayerIds.includes(user.id);
            const myAward = dayAwards.find((a) => a.awardedBy === user.id);
            if (!isPresent) {
              return `<span class="tag tag-neutral">Enkel voor aanwezigen</span>`;
            }
            if (myAward) {
              return `<span class="tag tag-green">Jouw stem gebruikt (1/1)</span>`;
            }
            return `<button type="button" class="btn btn-green btn-sm matchday-new-btn" id="btn-open-award-modal">${ICONS.plus} Kies 1 award</button>`;
          })()}
        </div>
        ${dayAwards.length === 0 ? `
          <p class="muted m-0">
            Elke aanwezige speler mag 1 award uitreiken — kies dus wijs!
          </p>
        ` : dayAwards.map((aw) => {
          const def = FUNNY_AWARDS.find((x) => x.key === aw.awardKey);
          const p = playersMap.get(aw.playerId);
          const giver = aw.awardedBy ? playersMap.get(aw.awardedBy) : null;
          const canDelete = user.isAdmin || aw.awardedBy === user.id;
          if (!def || !p) return '';
          return `
            <div class="award-item">
              <div class="row-gap-10">
                <span class="award-emoji" aria-hidden="true">${def.emoji}</span>
                <div>
                  <div class="award-item-title">${escapeHtml(def.title)} — <span class="text-clay">${escapeHtml(p.name)}</span></div>
                  <div class="muted text-xs">
                    ${aw.note ? `"${escapeHtml(aw.note)}" · ` : ''}
                    ${def.fantasyPoints >= 0 ? `+${def.fantasyPoints}` : def.fantasyPoints} pt
                    ${giver ? ` · door ${escapeHtml(giver.shortName)}` : ''}
                  </div>
                </div>
              </div>
              ${canDelete ? `<button class="btn-ghost" data-delete-award="${escapeHtml(aw.id)}" aria-label="Verwijderen">✕</button>` : ''}
            </div>
          `;
        }).join('')}
      </section>
    ` : ''}
  `;
}

export function renderFantasyTab(ui) {
  const validKeys = ['ploeg', 'ploegen', 'klassement'];
  const activeKey = validKeys.includes(ui.fantasySubTab) ? ui.fantasySubTab : 'ploeg';
  const items = [
    { key: 'ploeg', label: 'Ploeg', icon: 'users' },
    { key: 'ploegen', label: 'Punten', icon: 'trophy' },
    { key: 'klassement', label: 'Klassement', icon: 'chart' },
  ];

  const md = getSelectedMatchday(ui);
  const playersMap = getPlayersMap(ui.state);

  if (activeKey === 'klassement') {
    return `
      ${renderSubNavPills({
        title: 'Fantasy',
        group: 'fantasy',
        activeKey,
        items,
      })}
      <div
        class="subnav-panel"
        id="subpanel-fantasy"
        role="tabpanel"
        aria-labelledby="subtab-fantasy-klassement"
      >
        ${renderFantasyStandCard(ui)}
      </div>
    `;
  }

  if (!md) {
    return `
      ${renderSubNavPills({
        title: 'Fantasy',
        group: 'fantasy',
        activeKey,
        items,
      })}
      <div
        class="subnav-panel"
        id="subpanel-fantasy"
        role="tabpanel"
        aria-labelledby="subtab-fantasy-${escapeHtml(activeKey)}"
      >
        <div class="card"><p class="muted m-0">Geen speeldag gevonden.</p></div>
      </div>
    `;
  }

  const closed = isFantasyClosed(md, new Date(), ui.state.matches);
  const hasDraft = hasFantasyDraft(md, ui.state.matches);
  const fantasyLockedByDraft = !closed && !hasDraft;
  const budget = getFantasyBudget(md, playersMap, ui.state.matches);
  const budgetBonus = Math.max(0, budget - CONFIG.FANTASY_BUDGET);
  const deadlineText = getFantasyDeadlineLabel(md, new Date(), ui.state.matches);
  const totalCost = ui.draftPickedIds.reduce(
    (sum, id) => sum + (playersMap.get(id)?.points || 0),
    0
  );
  const remaining = budget - totalCost;
  const pct = Math.min(100, Math.round((totalCost / budget) * 100));
  const validation = validateFantasyPick(ui.draftPickedIds, ui.draftCaptainId, playersMap, budget);

  const confidenceMultLabel = `${String(FANTASY_RULES.CONFIDENCE_BOOSTER_MULTIPLIER).replace('.', ',')}x`;
  const attendanceBonus = FANTASY_RULES.ATTENDANCE_BONUS ?? 0;
  const user = getCurrentUser(ui);
  const isUserPresent = Boolean(user && md.attendingPlayerIds.includes(user.id));
  const hasDraftConfidence = Boolean(
    user && ui.draftCaptainId === user.id && ui.draftPickedIds.includes(user.id)
  );
  const savedMyPick =
    ui.state.fantasyPicks.find(
      (fp) => fp.matchdayId === md.id && fp.managerId === user?.id
    ) || null;
  const hasSavedMyPick = Boolean(savedMyPick);
  const draftUniqueIds = [...new Set(ui.draftPickedIds || [])];
  const savedUniqueIds = savedMyPick ? [...new Set(savedMyPick.pickedPlayerIds || [])] : [];
  const hasUnsavedChanges = Boolean(
    hasSavedMyPick &&
      (savedMyPick.captainId !== ui.draftCaptainId ||
        draftUniqueIds.length !== savedUniqueIds.length ||
        draftUniqueIds.some((id) => !savedUniqueIds.includes(id)))
  );
  const dayPicks = ui.state.fantasyPicks.filter((fp) => fp.matchdayId === md.id);
  const hasSubmittedScores = ui.state.matches.some((m) => m.matchdayId === md.id && m.completed);
  const playerScores = calculateMatchdayPlayerScores(md.id, ui.state.matches, ui.state.awards);

  if (activeKey === 'ploegen') {
    const rankedEntries = dayPicks
      .map((fp) => ({
        fp,
        manager: playersMap.get(fp.managerId),
        score: calculateManagerMatchdayScore(fp, playerScores, md),
      }))
      .sort((a, b) => b.score.total - a.score.total);
    const podiumSlots =
      rankedEntries.length === 1
        ? [{ entry: rankedEntries[0], rank: 1 }]
        : rankedEntries.length === 2
          ? [
              { entry: rankedEntries[1], rank: 2 },
              { entry: rankedEntries[0], rank: 1 },
            ]
          : [
              { entry: rankedEntries[1], rank: 2 },
              { entry: rankedEntries[0], rank: 1 },
              { entry: rankedEntries[2], rank: 3 },
            ];

    return `
      ${renderSubNavPills({
        title: 'Fantasy',
        group: 'fantasy',
        activeKey,
        items,
      })}
      <div
        class="subnav-panel"
        id="subpanel-fantasy"
        role="tabpanel"
        aria-labelledby="subtab-fantasy-ploegen"
      >
        ${renderMatchdayControl(ui, md, { showToolbar: false })}

        <section class="card">
          <div class="card-header">
            <div>
              <div class="section-label">Managerstand</div>
              <h2 class="card-title">Punten & ploegen (${dayPicks.length})</h2>
            </div>
          </div>
          ${dayPicks.length === 0 ? `
            <p class="muted m-0">Nog geen ploegen ingediend voor deze speeldag.</p>
          ` : !hasSubmittedScores ? `
            <p class="muted m-0">
              Ingediend door: <strong>${dayPicks.map((fp) => escapeHtml(playersMap.get(fp.managerId)?.shortName || '')).join(', ')}</strong>.
              Alle ingediende ploegen worden zichtbaar zodra de uitslagen zijn ingevuld.
            </p>
          ` : `
            <div class="fantasy-podium-stage ${rankedEntries.length === 1 ? 'is-single' : rankedEntries.length === 2 ? 'is-duo' : ''}" aria-label="Podium">
              ${podiumSlots.map(({ entry, rank }) => {
                const { fp, manager, score } = entry;
                const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉';
                return `
                  <div class="fantasy-podium-col is-rank-${rank}">
                    <div class="fantasy-podium-top">
                      <span class="fantasy-podium-medal" aria-hidden="true">${medal}</span>
                      <span class="avatar ${rank === 1 ? 'fantasy-podium-avatar-1' : 'avatar-sm'}" style="background:${safeHexColor(manager?.avatarColor)}" aria-hidden="true">${initials(manager?.name || fp.managerId)}</span>
                      <span class="fantasy-podium-name">${escapeHtml(manager?.shortName || manager?.name || fp.managerId)}</span>
                      <span class="fantasy-podium-pts">${score.total}</span>
                    </div>
                    <div class="fantasy-podium-step" aria-hidden="true">${rank}</div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="fantasy-results-list">
              ${rankedEntries.map(({ fp, manager, score }, rankIdx) => {
                const rank = rankIdx + 1;
                const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '';
                return `
                  <details class="fantasy-result-row ${rank <= 3 ? `is-top-${rank}` : ''}">
                    <summary class="fantasy-result-summary">
                      <span class="fantasy-result-rank" aria-label="Plaats ${rank}">${medal || rank}</span>
                      <span class="avatar avatar-sm" style="background:${safeHexColor(manager?.avatarColor)}" aria-hidden="true">${initials(manager?.name || fp.managerId)}</span>
                      <span class="fantasy-result-name">${escapeHtml(manager?.shortName || manager?.name || fp.managerId)}</span>
                      <span class="fantasy-result-score">${score.total} <span class="fantasy-result-unit">pt</span></span>
                      <span class="fantasy-result-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
                    </summary>
                    <div class="fantasy-bd-list">
                      ${score.playerDetails.map((d) => {
                        const p = playersMap.get(d.playerId);
                        const itemsList = playerScores.get(d.playerId)?.breakdown || [];
                        const parts = itemsList
                          .map((b) => `${b.label} (${b.points >= 0 ? `+${b.points}` : b.points})`)
                          .join(', ');
                        const subtotalLabel = d.isCaptain
                          ? `${d.basePoints} × 2 = ${d.finalPoints}`
                          : `${d.finalPoints}`;
                        return `
                          <div class="fantasy-bd-row">
                            <div class="fantasy-bd-main">
                              <strong>${d.isCaptain ? '👑 ' : ''}${escapeHtml(p?.shortName || d.playerId)}</strong>
                              <span class="fantasy-bd-sub">${escapeHtml(parts || 'Geen punten')}</span>
                            </div>
                            <span class="fantasy-bd-total">${escapeHtml(subtotalLabel)} pt</span>
                          </div>
                        `;
                      }).join('')}
                      ${score.confidenceBoosterPoints > 0 ? `
                        <div class="fantasy-bd-row is-bonus">
                          <div class="fantasy-bd-main">
                            <strong>💪 Confidence Booster</strong>
                            <span class="fantasy-bd-sub">${confidenceMultLabel} bij winst als kapitein</span>
                          </div>
                          <span class="fantasy-bd-total">+${score.confidenceBoosterPoints} pt</span>
                        </div>
                      ` : ''}
                      ${score.attendanceBonusPoints > 0 ? `
                        <div class="fantasy-bd-row is-bonus">
                          <div class="fantasy-bd-main">
                            <strong>📍 Aanwezigheidsbonus</strong>
                            <span class="fantasy-bd-sub">Zelf aanwezig op de speeldag</span>
                          </div>
                          <span class="fantasy-bd-total">+${score.attendanceBonusPoints} pt</span>
                        </div>
                      ` : ''}
                      <div class="fantasy-bd-row is-grand-total">
                        <strong>Totaal</strong>
                        <span class="fantasy-bd-total">${score.total} pt</span>
                      </div>
                    </div>
                  </details>
                `;
              }).join('')}
            </div>
          `}
        </section>
      </div>
    `;
  }

  const scout = computeFantasyScout(
    ui.state.players,
    ui.state.matchdays,
    ui.state.matches,
    ui.state.awards,
    md.attendingPlayerIds
  );

  const dayDraftPlayerIds = [
    ...new Set(
      (ui.state.matches || [])
        .filter((m) => m.matchdayId === md.id)
        .flatMap((m) => [...(m.teamAIds || []), ...(m.teamBIds || [])])
    ),
  ];
  const eligibleIds =
    md.attendingPlayerIds.length > 0 ? md.attendingPlayerIds : dayDraftPlayerIds;
  const attendingPlayersList = ui.state.players
    .filter((p) => (eligibleIds.length > 0 ? eligibleIds.includes(p.id) : true))
    .sort((a, b) => b.points - a.points);

  const renderFantasyPlayerRow = (p) => {
    const picked = ui.draftPickedIds.includes(p.id);
    const isCap = ui.draftCaptainId === p.id;
    const isGoldenTip = scout.goldenTip?.player.id === p.id;
    const attending = md.attendingPlayerIds.includes(p.id);
    const tooExpensive =
      !picked && (p.points > remaining || ui.draftPickedIds.length >= CONFIG.FANTASY_MAX_SQUAD_SIZE);
    const livePts = playerScores.get(p.id)?.total;
    const form = scout.metricsById.get(p.id);
    const metaParts = [];
    if (form?.sampleWeeks > 0) {
      metaParts.push(`<span>gem. ${String(form.avgForm).replace('.', ',')} pt</span>`);
    }
    if (livePts !== undefined) {
      metaParts.push(`<span class="fantasy-live-pts">nu ${livePts} pt</span>`);
    }
    if (!attending) {
      metaParts.push(`<span class="fantasy-absent">afwezig</span>`);
    }

    return `
      <div class="fantasy-row ${picked ? 'picked' : ''} ${tooExpensive && !closed ? 'too-expensive' : ''}">
        ${picked ? `
          <div class="fantasy-row-left is-static">
            <span class="avatar avatar-sm" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
            <div class="fantasy-row-text">
              <div class="fantasy-player-name">
                ${escapeHtml(p.name)}
                ${isGoldenTip ? `<span class="fantasy-tip-dot" title="Gouden Tip" aria-label="Gouden Tip">✦</span>` : ''}
                ${p.isReplacement ? `<span class="fantasy-guest-tag">Gast</span>` : ''}
              </div>
              ${metaParts.length > 0 ? `<div class="fantasy-meta">${metaParts.join('<span class="fantasy-meta-sep" aria-hidden="true">·</span>')}</div>` : ''}
            </div>
          </div>
        ` : `
          <button type="button" class="fantasy-row-left" data-toggle-fantasy-player="${escapeHtml(p.id)}" ${closed ? 'disabled' : ''}>
            <span class="avatar avatar-sm" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
            <div class="fantasy-row-text">
              <div class="fantasy-player-name">
                ${escapeHtml(p.name)}
                ${isGoldenTip ? `<span class="fantasy-tip-dot" title="Gouden Tip" aria-label="Gouden Tip">✦</span>` : ''}
                ${p.isReplacement ? `<span class="fantasy-guest-tag">Gast</span>` : ''}
              </div>
              ${metaParts.length > 0 ? `<div class="fantasy-meta">${metaParts.join('<span class="fantasy-meta-sep" aria-hidden="true">·</span>')}</div>` : ''}
            </div>
          </button>
        `}

        <div class="fantasy-row-right">
          <span class="fantasy-price">${p.points}</span>
          ${picked ? `
            <div class="fantasy-picked-actions">
              <button
                type="button"
                class="captain-btn ${isCap ? 'active' : ''}"
                data-set-captain="${escapeHtml(p.id)}"
                aria-label="Maak ${escapeHtml(p.name)} Kapitein"
                aria-pressed="${isCap}"
                title="Kapitein (2x punten)"
                ${closed ? 'disabled' : ''}
              >${isCap ? '2x' : 'C'}</button>
              <button
                type="button"
                class="fantasy-remove-btn"
                data-toggle-fantasy-player="${escapeHtml(p.id)}"
                aria-label="Verwijder ${escapeHtml(p.name)} uit je ploeg"
                ${closed ? 'disabled' : ''}
              >✕</button>
            </div>
          ` : `
            <button
              type="button"
              class="fantasy-add-btn"
              data-toggle-fantasy-player="${escapeHtml(p.id)}"
              aria-label="Kies ${escapeHtml(p.name)}"
              ${closed ? 'disabled' : ''}
            >+</button>
          `}
        </div>
      </div>
    `;
  };

  return `
    ${renderSubNavPills({
      title: 'Fantasy',
      group: 'fantasy',
      activeKey,
      items,
    })}
    <div
      class="subnav-panel"
      id="subpanel-fantasy"
      role="tabpanel"
      aria-labelledby="subtab-fantasy-ploeg"
    >
      ${renderMatchdayControl(ui, md, { showToolbar: false })}

      <section class="card fantasy-squad-card">
        <div class="card-header fantasy-card-header">
          <h2 class="card-title">
            Jouw Fantasy Ploeg
            ${hasSavedMyPick
              ? hasUnsavedChanges && !closed && hasDraft
                ? `<span class="tag tag-gold tag-inline">Niet opgeslagen</span>`
                : `<span class="tag tag-green tag-inline">Opgeslagen ✓</span>`
              : ''}
          </h2>
          <span class="tag ${closed ? 'tag-clay' : fantasyLockedByDraft ? 'tag-neutral' : 'tag-green'}">
            ${escapeHtml(fantasyLockedByDraft ? 'Nog geen loting' : deadlineText)}
          </span>
        </div>

        ${fantasyLockedByDraft ? (() => {
          const attendingCount = (md.attendingPlayerIds || []).length;
          const myRsvp = md.rsvp?.[user?.id] || (md.attendingPlayerIds?.includes(user?.id) ? 'yes' : null);
          const userNeedsRsvp = Boolean(user && !user.isReplacement && !myRsvp);
          return `
            <div class="fantasy-wait-box" role="status">
              <div class="fantasy-wait-title">Wachten op de loting</div>
              <p class="fantasy-wait-desc">
                Je kan je Fantasy-ploeg kiezen zodra de loting gemaakt is. Het budget past zich dan automatisch aan de spelers op de court aan.
              </p>
              <div class="fantasy-wait-chips">
                <span class="tag tag-neutral">${attendingCount}/8 aanwezig</span>
                <span class="tag tag-neutral">Loting bij 4, 6 of 8 spelers</span>
              </div>
              ${userNeedsRsvp ? `
                <div class="fantasy-wait-actions">
                  <button type="button" class="rsvp-btn" data-my-rsvp="yes">Aanwezig</button>
                  <button type="button" class="rsvp-btn" data-my-rsvp="no">Afwezig</button>
                </div>
              ` : ''}
            </div>
          `;
        })() : `
        <div class="budget-box is-fantasy-theme">
          <div class="budget-top">
            <div>
              <div class="budget-label">Budget</div>
              <div class="budget-num">${totalCost}<span class="budget-denom"> / ${budget}</span></div>
            </div>
            <div class="text-right">
              <div class="budget-label">Spelers (2–${CONFIG.FANTASY_MAX_SQUAD_SIZE})</div>
              <div class="budget-num">${ui.draftPickedIds.length}<span class="budget-denom"> / ${CONFIG.FANTASY_MAX_SQUAD_SIZE}</span></div>
            </div>
          </div>
          <div class="budget-bar-bg">
            <div class="budget-bar-fill ${totalCost > budget ? 'over' : pct >= 80 ? 'is-high' : ''}" style="width:${pct}%"></div>
          </div>
          ${(() => {
            const hasBudgetBonuses =
              budgetBonus > 0 ||
              hasDraftConfidence ||
              (attendanceBonus > 0 && (isUserPresent || !closed));
            if (remaining >= 0 && !hasBudgetBonuses) return '';
            return `
              <div class="budget-footer">
                ${remaining < 0 ? `<span class="budget-note">${Math.abs(remaining)} ptn te veel</span>` : ''}
                ${hasBudgetBonuses ? `
                  <div class="budget-bonuses">
                    ${budgetBonus > 0 ? `<span class="budget-bonus-chip is-subtle">+${budgetBonus} gastbudget</span>` : ''}
                    ${hasDraftConfidence ? `<span class="budget-bonus-chip is-gold">💪 Zelf C · ${confidenceMultLabel}</span>` : ''}
                    ${attendanceBonus > 0 ? (isUserPresent
                      ? `<span class="budget-bonus-chip is-mint">📍 Aanwezig · +${attendanceBonus} pt</span>`
                      : !closed
                        ? `<span class="budget-bonus-chip is-subtle">📍 Speel mee · +${attendanceBonus} pt</span>`
                        : '') : ''}
                  </div>
                ` : ''}
              </div>
            `;
          })()}
          <details class="rules-details">
            <summary>Puntentelling</summary>
            <div class="rules-mini-grid">
              <span>Gespeeld</span><strong>+${FANTASY_RULES.PLAYED}</strong>
              <span>Aanwezig (manager)</span><strong>+${attendanceBonus}</strong>
              <span>Winst / Gelijk</span><strong>+${FANTASY_RULES.WIN} / +${FANTASY_RULES.DRAW}</strong>
              <span>Per set / game</span><strong>+${FANTASY_RULES.PER_SET_WON} / +${FANTASY_RULES.PER_GAME_WON}</strong>
              <span>Bagel / Reuzendoder</span><strong>+${FANTASY_RULES.BAGEL_BONUS} / +${FANTASY_RULES.GIANT_KILLER_BONUS}</strong>
              <span>Kapitein / Zelf C (winst)</span><strong>2x / ${confidenceMultLabel}</strong>
              <span>Grappige awards</span><strong>-2 tot +3</strong>
            </div>
          </details>
        </div>

        ${(() => {
          const maxSlots = CONFIG.FANTASY_MAX_SQUAD_SIZE;
          const slotIds = [...new Set(ui.draftPickedIds || [])].slice(0, maxSlots);
          return `
            <div class="fantasy-lineup-strip" aria-label="Gekozen opstelling">
              ${Array.from({ length: maxSlots }, (_, idx) => {
                const pid = slotIds[idx];
                const p = pid ? playersMap.get(pid) : null;
                if (!p) {
                  return `
                    <div class="fantasy-slot is-empty" aria-hidden="true">
                      <span class="fantasy-slot-circle">?</span>
                      <span class="fantasy-slot-name">Leeg</span>
                    </div>
                  `;
                }
                const isCap = ui.draftCaptainId === p.id;
                const isSelfCap = Boolean(isCap && user && p.id === user.id);
                return `
                  <button
                    type="button"
                    class="fantasy-slot is-filled ${isCap ? 'is-captain' : ''} ${isSelfCap ? 'is-self-captain' : ''}"
                    data-set-captain="${escapeHtml(p.id)}"
                    aria-label="${escapeHtml(p.shortName)}${isCap ? ' (Kapitein)' : ' — maak kapitein'}"
                    aria-pressed="${isCap}"
                    ${closed ? 'disabled' : ''}
                  >
                    <span class="fantasy-slot-circle" style="background:${safeHexColor(p.avatarColor)}">
                      ${initials(p.name)}
                      ${isCap ? `<span class="fantasy-slot-badge" aria-hidden="true">${isSelfCap ? confidenceMultLabel : '2x'}</span>` : ''}
                    </span>
                    <span class="fantasy-slot-name">${isCap ? '👑 ' : ''}${escapeHtml(p.shortName)}</span>
                  </button>
                `;
              }).join('')}
            </div>
          `;
        })()}

        ${scout.goldenTip ? (() => {
          const tip = scout.goldenTip;
          const tipPicked = ui.draftPickedIds.includes(tip.player.id);
          const tipTooExpensive =
            !tipPicked &&
            (tip.player.points > remaining || ui.draftPickedIds.length >= CONFIG.FANTASY_MAX_SQUAD_SIZE);
          const avgLabel = String(tip.avgForm).replace('.', ',');
          const weeksLabel = tip.sampleWeeks === 1 ? '1 wk' : `${tip.sampleWeeks} wkn`;
          return `
            <div class="scout-tip-box" role="note">
              <span aria-hidden="true" class="scout-emoji">💡</span>
              <div class="scout-content">
                <div class="scout-title">Gouden Tip · ${escapeHtml(tip.player.shortName)}</div>
                <div class="scout-reason">
                  <strong>${avgLabel} pt/wk</strong> voor <strong>${tip.player.points} ptn</strong> · beste prijs-kwaliteit (${weeksLabel})
                </div>
              </div>
              ${tipPicked ? `
                <span class="tag tag-green scout-action-tag" aria-label="Gekozen">✓</span>
              ` : !closed ? `
                <button
                  type="button"
                  class="btn btn-outline btn-sm scout-pick-btn"
                  data-toggle-fantasy-player="${escapeHtml(tip.player.id)}"
                  aria-label="Kies Gouden Tip ${escapeHtml(tip.player.name)}"
                  ${tipTooExpensive ? 'disabled' : ''}
                >Kies</button>
              ` : ''}
            </div>
          `;
        })() : ''}

        <div class="fantasy-list-head" aria-hidden="true">
          <span>Aanwezig (${attendingPlayersList.length})</span>
          <span>Punten</span>
        </div>
        <div class="fantasy-list">
          ${attendingPlayersList.map(renderFantasyPlayerRow).join('')}
        </div>
        `}
      </section>
    </div>

    ${!closed && hasDraft ? `
      <div class="fantasy-sticky-bar" role="region" aria-label="Fantasy ploeg opslaan">
        <div class="fantasy-sticky-info">
          <div class="fantasy-sticky-nums">
            <strong class="${totalCost > budget ? 'text-clay' : ''}">${totalCost}/${budget} ptn</strong>
            <span aria-hidden="true">·</span>
            <span>${ui.draftPickedIds.length}/${CONFIG.FANTASY_MAX_SQUAD_SIZE} spelers</span>
          </div>
          <div class="fantasy-sticky-hint">
            ${!validation.valid
              ? escapeHtml(validation.error)
              : hasUnsavedChanges
                ? 'Wijzigingen nog niet opgeslagen'
                : hasDraftConfidence
                  ? `💪 ${confidenceMultLabel} Confidence actief (bij winst)`
                  : isUserPresent && attendanceBonus > 0
                    ? `📍 +${attendanceBonus} pt aanwezigheidsbonus actief`
                    : 'Klaar om op te slaan'}
          </div>
        </div>
        <button type="button" class="btn btn-clay btn-sm fantasy-sticky-save" id="btn-save-fantasy" ${!validation.valid ? 'disabled' : ''}>
          Opslaan
        </button>
      </div>
    ` : ''}
  `;
}

function renderSubNavPills({ title, group, activeKey, items }) {
  return `
    <div class="subnav-header">
      <h2 class="subnav-title">${escapeHtml(title)}</h2>
      <div class="subnav-pills" role="tablist" aria-label="${escapeHtml(title)} categorieën">
        ${items.map((item) => {
          const isActive = item.key === activeKey;
          const tabId = `subtab-${escapeHtml(group)}-${escapeHtml(item.key)}`;
          const panelId = `subpanel-${escapeHtml(group)}`;
          const iconMarkup =
            typeof item.icon === 'string' && item.icon.trim().startsWith('<')
              ? item.icon
              : isActive
                ? ICONS_FILLED[item.icon] || ICONS[item.icon] || ''
                : ICONS[item.icon] || '';
          return `
            <button
              type="button"
              id="${tabId}"
              role="tab"
              aria-selected="${isActive}"
              aria-controls="${panelId}"
              tabindex="${isActive ? '0' : '-1'}"
              class="subnav-pill ${isActive ? 'is-active' : ''}"
              data-subtab-group="${escapeHtml(group)}"
              data-subtab="${escapeHtml(item.key)}"
            >
              <span class="subnav-pill-icon" aria-hidden="true">${iconMarkup}</span>
              <span>${escapeHtml(item.label)}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderTennisStandCard(ui) {
  const doublesMatches = (ui.state.matches || []).filter(isDoublesMatch);
  const tennisStats = computePlayerStats(
    ui.state.players,
    doublesMatches,
    ui.state.fantasyPicks,
    ui.state.awards,
    ui.state.matchdays
  ).filter((st) => !st.player.isReplacement || st.played > 0);
  const viewerId = ui.currentUserId;

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">On the court</div>
          <h2 class="card-title">Dubbel Klassement</h2>
        </div>
      </div>
      <div class="table-wrap">
        <table class="rg-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Speler</th>
              <th class="text-center">W-G-V</th>
              <th class="text-center">Sets</th>
              <th class="text-right">Games</th>
              <th class="text-right">Win%</th>
            </tr>
          </thead>
          <tbody>
            ${tennisStats.map((st, idx) => `
              <tr class="${st.player.id === viewerId ? 'is-me-row' : ''}">
                <td><span class="rank-num">${idx + 1}</span></td>
                <td>
                  <button type="button" class="link-row-btn" data-open-player="${escapeHtml(st.player.id)}" aria-label="Bekijk profiel van ${escapeHtml(st.player.name)}">
                    <span class="avatar avatar-sm" style="background:${safeHexColor(st.player.avatarColor)}" aria-hidden="true">${initials(st.player.name)}</span>
                    <span class="link-row-name">
                      <strong>${escapeHtml(st.player.shortName)}</strong>
                      ${st.player.isReplacement ? ` <span class="tag tag-neutral tag-tiny">Gast</span>` : ''}
                    </span>
                    <span class="profile-chevron" aria-hidden="true">›</span>
                  </button>
                </td>
                <td class="text-center">${st.wins}-${st.draws}-${st.losses}</td>
                <td class="text-center muted">${st.setsWon}-${st.setsLost}</td>
                <td class="text-right muted">${st.gameDiff > 0 ? `+${st.gameDiff}` : st.gameDiff}</td>
                <td class="text-right cell-win">${st.winPct}%</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderFantasyStandCard(ui) {
  const fantasyBoard = buildFantasyLeaderboard(
    ui.state.players,
    ui.state.matchdays,
    ui.state.matches,
    ui.state.fantasyPicks,
    ui.state.awards
  );
  const viewerId = ui.currentUserId;

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">Managerstand</div>
          <h2 class="card-title">Fantasy Klassement</h2>
        </div>
      </div>
      <div class="table-wrap">
        <table class="rg-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Manager</th>
              <th class="text-center">Wk</th>
              <th class="text-right">Laatste</th>
              <th class="text-right">Best</th>
              <th class="text-right">Totaal</th>
            </tr>
          </thead>
          <tbody>
            ${fantasyBoard.map((row, idx) => `
              <tr class="${row.player.id === viewerId ? 'is-me-row' : ''}">
                <td><span class="rank-num ${idx === 0 && row.totalPoints > 0 ? 'rank-1' : ''}">${idx === 0 && row.totalPoints > 0 ? '👑' : idx + 1}</span></td>
                <td>
                  <button type="button" class="link-row-btn" data-open-player="${escapeHtml(row.player.id)}" aria-label="Bekijk profiel van ${escapeHtml(row.player.name)}">
                    <span class="avatar avatar-sm" style="background:${safeHexColor(row.player.avatarColor)}" aria-hidden="true">${initials(row.player.name)}</span>
                    <span class="link-row-name"><strong>${escapeHtml(row.player.shortName)}</strong></span>
                    <span class="profile-chevron" aria-hidden="true">›</span>
                  </button>
                </td>
                <td class="text-center muted">${row.weeksPlayed}</td>
                <td class="text-right muted">${row.lastWeekPoints}</td>
                <td class="text-right muted">${row.bestWeek}</td>
                <td class="text-right cell-total">${row.totalPoints}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

export function renderStandTab(ui) {
  return `
    ${renderTennisStandCard(ui)}
    ${renderFantasyStandCard(ui)}
  `;
}

export function renderEnkelsTab(ui) {
  const playersMap = getPlayersMap(ui.state);
  const mdById = new Map((ui.state.matchdays || []).map((md) => [md.id, md]));
  const user = getCurrentUser(ui);
  const viewerId = ui.currentUserId;

  const matchdaySingles = (ui.state.matches || [])
    .filter((m) => m.completed && isSinglesMatch(m))
    .map((m) => {
      const md = mdById.get(m.matchdayId);
      return {
        ...m,
        date: md?.date || '',
        label: md?.label ? cleanMatchdayLabel(md.label) : 'Speeldag',
        isCasual: false,
      };
    });

  const allCasualMatches = ui.state.casualMatches || [];
  const pendingCasual = allCasualMatches
    .filter((cm) => !isCasualConfirmed(cm))
    .map((cm) => casualToMatchShape(cm, playersMap))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const confirmedCasual = allCasualMatches
    .filter((cm) => isCasualConfirmed(cm))
    .map((cm) => casualToMatchShape(cm, playersMap));

  const allSingles = [...matchdaySingles, ...confirmedCasual].sort((a, b) => {
    const da = String(a.date || '');
    const db = String(b.date || '');
    return db.localeCompare(da) || ((b.roundNumber || 0) - (a.roundNumber || 0)) || ((b.courtNumber || 0) - (a.courtNumber || 0));
  });

  const singlesStats = computePlayerStats(
    ui.state.players,
    allSingles,
    [],
    [],
    ui.state.matchdays
  ).filter((st) => st.played > 0);

  return `
    <section class="card interclub-hero-card">
      <div class="card-header">
        <div>
          <div class="section-label">Speeldag & losse matchen</div>
          <h2 class="card-title">Enkels</h2>
        </div>
        <button type="button" class="btn btn-green btn-sm" id="btn-add-casual-match">
          ${ICONS.plus} Enkel toevoegen
        </button>
      </div>
      <p class="muted text-xs m-0">
        Enkels tussen vaste spelers tellen mee in het klassement en Stats zodra de andere speler de score bevestigt.
      </p>
    </section>

    ${pendingCasual.length > 0 ? `
      <section class="card casual-pending-card">
        <div class="card-header">
          <div>
            <div class="section-label">Actie nodig</div>
            <h2 class="card-title">Wacht op bevestiging (${pendingCasual.length})</h2>
          </div>
        </div>
        <div class="enkels-list">
          ${pendingCasual.map((m) => {
            const pA = playersMap.get(m.teamAIds?.[0]);
            const pB = playersMap.get(m.teamBIds?.[0]);
            const scoreEval = evaluateMatchScore(m);
            const scoreText = formatMatchScore(m, ', ');
            const dateLabel = m.date ? cleanMatchdayLabel(m.label || formatMatchdayLabel(m.date)) : m.label;
            const rawCm = allCasualMatches.find((cm) => cm.id === m.id);
            const canConfirm = canUserConfirmCasualMatch(rawCm, viewerId);
            const waitingForId = m.createdBy === m.teamAIds?.[0] ? m.teamBIds?.[0] : m.teamAIds?.[0];
            const waitingForName = playersMap.get(waitingForId)?.shortName || 'de tegenstander';
            const canManage = Boolean(
              user?.isAdmin ||
                m.createdBy === viewerId ||
                m.teamAIds?.[0] === viewerId ||
                m.teamBIds?.[0] === viewerId
            );
            return `
              <div class="enkels-row is-pending-confirm">
                <div class="enkels-row-top">
                  <div class="enkels-row-meta">
                    <span class="tag tag-neutral tag-mini">Wacht op ${escapeHtml(waitingForName)}</span>
                    <span class="interclub-date">${escapeHtml(dateLabel)}</span>
                  </div>
                  <span class="tag tag-gold tag-mini">${escapeHtml(scoreText)}</span>
                </div>
                <div class="enkels-players">
                  <button type="button" class="enkels-player-link ${scoreEval.aWon ? 'is-winner' : ''}" data-open-player="${escapeHtml(m.teamAIds?.[0] || '')}">
                    ${escapeHtml(pA?.shortName || m.teamAIds?.[0] || '?')}
                  </button>
                  <span class="muted text-xs">vs.</span>
                  <button type="button" class="enkels-player-link ${scoreEval.bWon ? 'is-winner' : ''}" data-open-player="${escapeHtml(m.teamBIds?.[0] || '')}">
                    ${escapeHtml(pB?.shortName || m.teamBIds?.[0] || '?')}
                  </button>
                </div>
                ${canConfirm || canManage ? `
                  <div class="interclub-row-actions">
                    ${canConfirm ? `
                      <button type="button" class="btn btn-green btn-sm" data-confirm-casual="${escapeHtml(m.id)}">
                        Bevestig score
                      </button>
                    ` : ''}
                    ${canManage ? `
                      <button type="button" class="btn btn-outline btn-sm" data-edit-casual="${escapeHtml(m.id)}">
                        ${canConfirm ? 'Aanpassen' : 'Bewerken'}
                      </button>
                    ` : ''}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </section>
    ` : ''}

    ${singlesStats.length > 0 ? `
      <section class="card">
        <div class="card-header">
          <div>
            <div class="section-label">Klassement</div>
            <h2 class="card-title">Enkel Klassement</h2>
          </div>
        </div>
        <div class="table-wrap">
          <table class="rg-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Speler</th>
                <th class="text-center">W-G-V</th>
                <th class="text-center">Sets</th>
                <th class="text-right">Games</th>
                <th class="text-right">Win%</th>
              </tr>
            </thead>
            <tbody>
              ${singlesStats.map((st, idx) => `
                <tr class="${st.player.id === viewerId ? 'is-me-row' : ''}">
                  <td><span class="rank-num">${idx + 1}</span></td>
                  <td>
                    <button type="button" class="link-row-btn" data-open-player="${escapeHtml(st.player.id)}" aria-label="Bekijk profiel van ${escapeHtml(st.player.name)}">
                      <span class="avatar avatar-sm" style="background:${safeHexColor(st.player.avatarColor)}" aria-hidden="true">${initials(st.player.name)}</span>
                      <span class="link-row-name">
                        <strong>${escapeHtml(st.player.shortName)}</strong>
                        ${st.player.isReplacement ? ` <span class="tag tag-neutral tag-tiny">Gast</span>` : ''}
                      </span>
                      <span class="profile-chevron" aria-hidden="true">›</span>
                    </button>
                  </td>
                  <td class="text-center">${st.wins}-${st.draws}-${st.losses}</td>
                  <td class="text-center muted">${st.setsWon}-${st.setsLost}</td>
                  <td class="text-right muted">${st.gameDiff > 0 ? `+${st.gameDiff}` : st.gameDiff}</td>
                  <td class="text-right cell-win">${st.winPct}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    ` : ''}

    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">Resultaten</div>
          <h2 class="card-title">Gespeelde enkels (${allSingles.length})</h2>
        </div>
      </div>
      ${allSingles.length === 0 ? `
        <div class="stats-empty-state">
          <div class="stats-empty-title">Nog geen enkels gespeeld</div>
          <p class="muted m-0">
            Enkels van een speeldag met 6 spelers verschijnen hier vanzelf. Losse enkels voeg je bovenaan toe.
          </p>
        </div>
      ` : `
        <div class="enkels-list">
          ${allSingles.map((m) => {
            const pA = playersMap.get(m.teamAIds?.[0]);
            const pB = playersMap.get(m.teamBIds?.[0]);
            const scoreEval = evaluateMatchScore(m);
            const scoreText = formatMatchScore(m, ', ');
            const dateLabel = m.date ? cleanMatchdayLabel(m.label || formatMatchdayLabel(m.date)) : m.label;
            const canManage =
              m.isCasual &&
              Boolean(
                user?.isAdmin ||
                  m.createdBy === viewerId ||
                  m.teamAIds?.[0] === viewerId ||
                  m.teamBIds?.[0] === viewerId
              );
            return `
              <div class="enkels-row">
                <div class="enkels-row-top">
                  <div class="enkels-row-meta">
                    <span class="tag ${m.isCasual ? 'tag-clay' : 'tag-green'} tag-mini">${m.isCasual ? 'Los' : 'Speeldag'}</span>
                    <span class="interclub-date">${escapeHtml(dateLabel)}</span>
                  </div>
                  <span class="tag tag-gold tag-mini">${escapeHtml(scoreText)}</span>
                </div>
                <div class="enkels-players">
                  <button type="button" class="enkels-player-link ${scoreEval.aWon ? 'is-winner' : ''}" data-open-player="${escapeHtml(m.teamAIds?.[0] || '')}">
                    ${escapeHtml(pA?.shortName || m.teamAIds?.[0] || '?')}
                  </button>
                  <span class="muted text-xs">vs.</span>
                  <button type="button" class="enkels-player-link ${scoreEval.bWon ? 'is-winner' : ''}" data-open-player="${escapeHtml(m.teamBIds?.[0] || '')}">
                    ${escapeHtml(pB?.shortName || m.teamBIds?.[0] || '?')}
                  </button>
                </div>
                ${canManage ? `
                  <div class="interclub-row-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-casual="${escapeHtml(m.id)}">
                      Bewerken
                    </button>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>
  `;
}

export function renderCompetitieTab(ui) {
  const validKeys = ['tennis', 'enkels', 'interclub'];
  const activeKey = validKeys.includes(ui.competitieSubTab) ? ui.competitieSubTab : 'tennis';
  const items = [
    { key: 'tennis', label: 'Dubbel Plezier', icon: ICONS.tennis },
    { key: 'enkels', label: 'Enkels', icon: ICONS.user },
    { key: 'interclub', label: 'Interclub', icon: ICONS.shield },
  ];

  const panelContent =
    activeKey === 'interclub'
      ? renderInterclubTab(ui)
      : activeKey === 'enkels'
        ? renderEnkelsTab(ui)
        : renderTennisStandCard(ui);

  return `
    ${renderSubNavPills({
      title: 'Competitie',
      group: 'competitie',
      activeKey,
      items,
    })}
    <div
      class="subnav-panel"
      id="subpanel-competitie"
      role="tabpanel"
      aria-labelledby="subtab-competitie-${escapeHtml(activeKey)}"
    >
      ${panelContent}
    </div>
  `;
}

export function renderStatsTab(ui) {
  const validKeys = ['hof', 'players'];
  const activeKey = validKeys.includes(ui.statsSubTab) ? ui.statsSubTab : 'hof';
  const items = [
    { key: 'hof', label: 'Hall of Fame', icon: ICONS.star },
    { key: 'players', label: 'Spelers', icon: ICONS.users },
  ];

  const allStatsMatches = getAllStatsMatches(ui.state);
  const playerStats = computePlayerStats(
    ui.state.players,
    allStatsMatches,
    ui.state.fantasyPicks,
    ui.state.awards,
    ui.state.matchdays
  );

  const panelContent =
    activeKey === 'players'
      ? `
        <section class="card">
          <div class="card-header">
            <div>
              <div class="section-label">Spelers</div>
              <h2 class="card-title">Profielen & partners</h2>
            </div>
          </div>
          <div class="stack-8">
            ${playerStats.map((st) => `
              <button type="button" class="list-card profile-card-clickable" data-open-player="${escapeHtml(st.player.id)}" aria-label="Bekijk volledig profiel van ${escapeHtml(st.player.name)}">
                <div class="list-card-top">
                  <div class="row-gap-10">
                    <span class="avatar" style="background:${safeHexColor(st.player.avatarColor)}" aria-hidden="true">${initials(st.player.name)}</span>
                    <div>
                      <div class="profile-name">${escapeHtml(st.player.name)}</div>
                      <div class="muted text-xs">
                        ${st.player.points} ptn · ${st.played} matchen (${st.wins}W / ${st.losses}V)
                      </div>
                    </div>
                  </div>
                  <div class="row-gap-6">
                    <span class="tag tag-green">${st.winPct}%</span>
                    <span class="profile-chevron" aria-hidden="true">›</span>
                  </div>
                </div>
                <div class="profile-stats">
                  <span>Sets: <strong>${st.setsWon}–${st.setsLost}</strong></span>
                  <span>Beste partner: <strong>${st.bestPartner ? `${escapeHtml(st.bestPartner.player.shortName)} (${st.bestPartner.wins}/${st.bestPartner.played})` : '—'}</strong></span>
                  <span>Vaakst verslagen: <strong>${st.bestOpponent ? `${escapeHtml(st.bestOpponent.player.shortName)} (${st.bestOpponent.wins}W)` : '—'}</strong></span>
                  <span>Reeks: <strong>${st.bestStreak}</strong></span>
                </div>
              </button>
            `).join('')}
          </div>
        </section>
      `
      : (() => {
          const funnyHighlights = computeFunnyHighlights(playerStats);
          const hasPlayedMatches = allStatsMatches.some((m) => m.completed);
          return `
            <section class="card">
              <div class="card-header">
                <div>
                  <div class="section-label">Prijzenkast</div>
                  <h2 class="card-title">Hall of Fame</h2>
                </div>
              </div>
              ${hasPlayedMatches ? `
                <div class="funny-grid">
                  ${funnyHighlights.map((h) => `
                    <div class="funny-card">
                      <div class="funny-title"><span>${h.emoji}</span><span>${escapeHtml(h.title)}</span></div>
                      <div class="muted text-xxs">${escapeHtml(h.subtitle)}</div>
                      <div class="funny-winner">${escapeHtml(h.winner)}</div>
                      <div class="funny-metric">${escapeHtml(h.metric)}</div>
                    </div>
                  `).join('')}
                </div>
              ` : `
                <div class="stats-empty-state">
                  <div class="stats-empty-title">Nog geen uitslagen gespeeld</div>
                  <p class="muted m-0">Zodra de eerste wedstrijdscore wordt ingevuld, verschijnen hier automatisch de Hall of Fame-titels, reeksen en duo-statistieken.</p>
                </div>
              `}
            </section>
          `;
        })();

  return `
    ${renderSubNavPills({
      title: 'Stats',
      group: 'stats',
      activeKey,
      items,
    })}
    <div
      class="subnav-panel"
      id="subpanel-stats"
      role="tabpanel"
      aria-labelledby="subtab-stats-${escapeHtml(activeKey)}"
    >
      ${panelContent}
    </div>
  `;
}

const INTERCLUB_PORTAL_URL = 'https://www.tennisenpadelvlaanderen.be/nl/tennis/tennis_interclub';

function getDaysUntilLabel(isoDate, todayISO) {
  const target = parseISODate(isoDate);
  const today = parseISODate(todayISO);
  if (!target || !today) return '';
  const tMs = new Date(target.year, target.month, target.day).getTime();
  const nowMs = new Date(today.year, today.month, today.day).getTime();
  const diffDays = Math.round((tMs - nowMs) / 86400000);
  if (diffDays === 0) return 'Vandaag';
  if (diffDays === 1) return 'Morgen';
  if (diffDays > 1) return `Over ${diffDays} dagen`;
  if (diffDays === -1) return 'Gisteren';
  return `${Math.abs(diffDays)} dagen geleden`;
}

export function renderInterclubTab(ui) {
  const todayISO = formatLocalISO();
  const fixtures = Array.isArray(ui.interclubMatches) ? ui.interclubMatches : [];
  const upcoming = fixtures
    .filter((f) => !f.score && f.date >= todayISO)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || String(a.time || '').localeCompare(String(b.time || '')));
  const played = fixtures
    .filter((f) => Boolean(f.score) || f.date < todayISO)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const renderFixtureRow = (f) => {
    const isHome = f.venue !== 'away';
    const dayLabel = f.date ? formatMatchdayLabel(f.date) : 'Datum te bepalen';
    const countdown = f.date ? getDaysUntilLabel(f.date, todayISO) : '';
    return `
      <div class="interclub-row">
        <div class="interclub-row-top">
          <div class="interclub-row-meta">
            <span class="tag ${isHome ? 'tag-green' : 'tag-clay'} tag-mini">${isHome ? 'Thuis' : 'Uit'}</span>
            <span class="interclub-date">${escapeHtml(dayLabel)}${f.time ? ` · ${escapeHtml(f.time)}` : ''}</span>
          </div>
          ${f.score
            ? `<span class="tag tag-gold tag-mini">${escapeHtml(f.score)}</span>`
            : countdown
              ? `<span class="muted text-xxs">${escapeHtml(countdown)}</span>`
              : ''}
        </div>
        <div class="interclub-opponent">vs. ${escapeHtml(f.opponent || 'Onbekende tegenstander')}</div>
        ${f.location ? `<div class="muted text-xs">${escapeHtml(f.location)}</div>` : ''}
        <div class="interclub-row-actions">
          <button type="button" class="btn btn-outline btn-sm" data-edit-interclub="${escapeHtml(f.id)}">
            Bewerken
          </button>
        </div>
      </div>
    `;
  };

  return `
    <section class="card interclub-hero-card">
      <div class="card-header">
        <h2 class="card-title">TPC Bocholt</h2>
        <span class="tag tag-green">Heren 35 · Afd. 3</span>
      </div>
      <p class="muted text-xs mb-12">
        Overzicht van geplande interclubontmoetingen met onze ploeg op basis van Tennis en Padel Vlaanderen.
      </p>
      <div class="interclub-hero-actions">
        <button type="button" class="btn btn-green btn-sm" id="btn-add-interclub">
          ${ICONS.plus} Ontmoeting toevoegen
        </button>
        <a
          href="${INTERCLUB_PORTAL_URL}"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-outline btn-sm interclub-ext-link"
        >
          Tennis Vlaanderen ${ICONS.external}
        </a>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">Kalender</div>
          <h2 class="card-title">Aankomende ontmoetingen (${upcoming.length})</h2>
        </div>
      </div>
      ${upcoming.length === 0 ? `
        <div class="stats-empty-state">
          <div class="stats-empty-title">Nog geen ontmoetingen gepland</div>
          <p class="muted m-0">
            Zodra de kalender van Heren 35 - 3 gepubliceerd is op Tennis en Padel Vlaanderen, voeg je de matchen hier toe.
          </p>
        </div>
      ` : `
        <div class="interclub-list">
          ${upcoming.map(renderFixtureRow).join('')}
        </div>
      `}
    </section>

    ${played.length > 0 ? `
      <section class="card">
        <div class="card-header">
          <div>
            <div class="section-label">Resultaten</div>
            <h2 class="card-title">Afgelopen / gespeeld (${played.length})</h2>
          </div>
        </div>
        <div class="interclub-list">
          ${played.map(renderFixtureRow).join('')}
        </div>
      </section>
    ` : ''}

    <div class="muted text-xs interclub-note">
      Let op: Tennis en Padel Vlaanderen biedt geen publieke live feed voor automatische synchronisatie in de browser. Ontmoetingen worden lokaal op dit toestel bewaard.
    </div>
  `;
}
