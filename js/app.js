// De Beekers — Minimalist Roland Garros Tennis & Fantasy App
import { CONFIG } from './config.js';
import {
  DEFAULT_PLAYERS,
  FANTASY_RULES,
  FUNNY_AWARDS,
  addDaysISO,
  cleanMatchdayLabel,
  formatLocalISO,
  formatMatchdayLabel,
  getNextWednesdayISO,
} from './data/defaultData.js';
import {
  buildFantasyLeaderboard,
  calculateManagerMatchdayScore,
  calculateMatchdayPlayerScores,
  computeFantasyScout,
  getFantasyDeadlineLabel,
  isFantasyClosed,
  validateFantasyPick,
} from './fantasy.js';
import { formatDrawForWhatsApp, formatRecapForWhatsApp } from './share.js';
import {
  evaluateMatchScore,
  formatMatchScore,
  getMatchSets,
  isCompletedSet,
} from './matchScore.js';
import {
  getBalanceBadge,
  shuffleBalancedMatches,
  swapPlayersInRound,
} from './shuffler.js';
import { computeFunnyHighlights, computePlayerStats } from './stats.js';
import {
  exportStateBackup,
  getSavedSessionPlayerId,
  resetLocalDemoData,
  setSavedSessionPlayerId,
  store,
  uid,
} from './store.js';

const DEFAULT_PLAYERS_BY_ID = new Map(DEFAULT_PLAYERS.map((p) => [p.id, p]));

// ============================================================
// Minimalist Inline SVG Icons
// ============================================================
const ICONS = {
  calendar: `<svg class="icon" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`,
  trophy: `<svg class="icon" viewBox="0 0 24 24"><path d="M6 9H4a2 2 0 0 1-2-2V5h4M18 9h2a2 2 0 0 0 2-2V5h-4M6 4h12v6a6 6 0 0 1-12 0V4zM12 16v4M8 20h8"/></svg>`,
  chart: `<svg class="icon" viewBox="0 0 24 24"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>`,
  star: `<svg class="icon" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  settings: `<svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 .99-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51.99H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  refresh: `<svg class="icon" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`,
  share: `<svg class="icon" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
  swap: `<svg class="icon" viewBox="0 0 24 24"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
};

const ICONS_FILLED = {
  calendar: `<svg class="icon icon-filled" viewBox="0 0 24 24"><path d="M16 2v4M8 2v4" fill="none" stroke="currentColor" stroke-width="2.1"/><rect x="3" y="4" width="18" height="18" rx="2.5" fill="currentColor" stroke="currentColor" stroke-width="1.4"/><path d="M3 10h18" stroke="#fff" stroke-width="1.8"/><circle cx="8.5" cy="14.5" r="1.2" fill="#fff" stroke="none"/><circle cx="12" cy="14.5" r="1.2" fill="#fff" stroke="none"/><circle cx="15.5" cy="14.5" r="1.2" fill="#fff" stroke="none"/><circle cx="8.5" cy="18" r="1.2" fill="#fff" stroke="none"/><circle cx="12" cy="18" r="1.2" fill="#fff" stroke="none"/></svg>`,
  trophy: `<svg class="icon icon-filled" viewBox="0 0 24 24"><path d="M6 9H4a2 2 0 0 1-2-2V5h4M18 9h2a2 2 0 0 0 2-2V5h-4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 4h12v6a6 6 0 0 1-12 0V4z" fill="currentColor" stroke="currentColor" stroke-width="1.5"/><path d="M12 16v4M8 20h8" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>`,
  chart: `<svg class="icon icon-filled" viewBox="0 0 24 24"><rect x="4" y="12" width="4.2" height="9" rx="1.2" fill="currentColor" stroke="none"/><rect x="9.9" y="4" width="4.2" height="17" rx="1.2" fill="currentColor" stroke="none"/><rect x="15.8" y="9" width="4.2" height="12" rx="1.2" fill="currentColor" stroke="none"/></svg>`,
  star: `<svg class="icon icon-filled" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor" stroke="currentColor" stroke-width="1.6"/></svg>`,
};

// ============================================================
// App State
// ============================================================
const ui = {
  state: null,
  currentUserId: null,
  activeTab: 'woensdag',
  selectedMatchdayId: null,
  busy: false,

  // Login / PIN flow
  pinPlayerId: null,
  pinBuffer: '',
  pinSetupFirst: null,
  pinError: '',
  pinFailedAttempts: (() => {
    try { return Number(localStorage.getItem('tw_pin_fails') || 0); } catch { return 0; }
  })(),
  pinLockedUntil: (() => {
    try { return Number(localStorage.getItem('tw_pin_lock') || 0); } catch { return 0; }
  })(),
  pinLockTimer: null,
  lastVisibilitySyncAt: 0,
  lastModalTriggerSelector: null,
  pushSubscribed: false,

  // Handmatig spelers wisselen
  swapRoundNumber: null,
  swapFirstPlayerId: null,

  // Fantasy draft buffer
  draftPickedIds: [],
  draftCaptainId: null,
  draftMatchdayId: null,

  // Active modal
  modal: null,
  isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
};

function getPlayersMap() {
  return new Map((ui.state?.players || []).map((p) => [p.id, p]));
}

function getCurrentUser() {
  return getPlayersMap().get(ui.currentUserId) || null;
}

function getSelectedMatchday() {
  if (!ui.state?.matchdays?.length) return null;
  return (
    ui.state.matchdays.find((m) => m.id === ui.selectedMatchdayId) ||
    ui.state.matchdays[0]
  );
}

function initials(name) {
  return escapeHtml(
    (name || '?')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('')
  );
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeHexColor(color, fallback = '#0F4C3A') {
  return /^#[0-9a-fA-F]{3,8}$/.test(String(color || '').trim()) ? color.trim() : fallback;
}

function safeTennisStatsId(id) {
  const s = String(id || '').trim();
  return /^\d+$/.test(s) ? s : '';
}

function cssAttrEscape(val) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(String(val));
  }
  return String(val).replace(/["\\]/g, '\\$&');
}

function toFriendlyError(err) {
  const msg = String(err?.message || err || '');
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Geen verbinding met de server. Controleer je internet.';
  }
  if (/row-level security|permission denied|not authorized/i.test(msg)) {
    return 'Geen rechten voor deze actie.';
  }
  if (/duplicate key|unique constraint|idx_awards_one_per_voter/i.test(msg)) {
    return 'Deze invoer bestaat al voor deze speeldag.';
  }
  return msg || 'Er ging iets mis. Probeer opnieuw.';
}

function persistPinGuard() {
  try {
    localStorage.setItem('tw_pin_fails', String(ui.pinFailedAttempts));
    localStorage.setItem('tw_pin_lock', String(ui.pinLockedUntil));
  } catch {
    // negeer opslagfouten in private browsing
  }
}

function clearPinLockTimer() {
  if (ui.pinLockTimer) {
    clearInterval(ui.pinLockTimer);
    ui.pinLockTimer = null;
  }
}

function startPinLockCountdown() {
  clearPinLockTimer();
  ui.pinLockTimer = setInterval(() => {
    if (Date.now() >= ui.pinLockedUntil) {
      clearPinLockTimer();
      ui.pinLockedUntil = 0;
      ui.pinError = '';
      persistPinGuard();
    }
    if (!ui.currentUserId && ui.pinPlayerId) render();
    else clearPinLockTimer();
  }, 1000);
}

function openConfirmModal({ title, message, confirmLabel = 'Bevestigen', confirmTone = 'btn-clay', onConfirm }) {
  ui.lastModalTriggerSelector = captureFocusDescriptor();
  ui.modal = {
    type: 'confirm',
    payload: { title, message, confirmLabel, confirmTone, onConfirm },
  };
  render();
  // Safe default: focus op Annuleer bij destructieve bevestigingsdialogen
  document.getElementById('btn-close-modal')?.focus();
}

function restoreFocusAfterModal() {
  const sel = ui.lastModalTriggerSelector;
  ui.lastModalTriggerSelector = null;
  if (sel) {
    try {
      document.querySelector(sel)?.focus();
    } catch {
      // negeer ongeldige selector
    }
  }
}

function captureFocusDescriptor() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  if (el.id) return `[id="${cssAttrEscape(el.id)}"]`;
  const attrs = ['data-pin-digit', 'data-toggle-fantasy-player', 'data-set-captain', 'data-toggle-attend', 'data-tab', 'data-my-rsvp', 'data-step-score', 'data-reshuffle-round', 'data-delete-award', 'data-reset-pin', 'data-delete-guest'];
  for (const attr of attrs) {
    if (el.hasAttribute?.(attr)) {
      const val = el.getAttribute(attr);
      if (attr === 'data-step-score') {
        const idx = el.getAttribute('data-set-idx') || '';
        const delta = el.getAttribute('data-delta') || '';
        return `[data-step-score="${cssAttrEscape(val)}"][data-set-idx="${cssAttrEscape(idx)}"][data-delta="${cssAttrEscape(delta)}"]`;
      }
      return `[${attr}="${cssAttrEscape(val)}"]`;
    }
  }
  return null;
}

async function ensureNextWednesdayOpen(afterDateISO) {
  const nextDate = addDaysISO(afterDateISO, 7);
  const exists = ui.state.matchdays.find((m) => m.date === nextDate);
  if (exists) return exists;
  const nextMd = {
    id: uid('md'),
    date: nextDate,
    label: formatMatchdayLabel(nextDate),
    status: 'open',
    attendingPlayerIds: [],
    rsvp: {},
  };
  const saved = await store.saveMatchday(ui.state, nextMd);
  ui.state.matchdays.sort((a, b) => b.date.localeCompare(a.date));
  return saved;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function showToast(message, isError = false) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'toast-error' : ''}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function withAction(fn) {
  if (ui.busy) return;
  ui.busy = true;
  document.body?.classList.add('is-busy');
  try {
    await fn();
  } catch (err) {
    console.error(err);
    showToast(toFriendlyError(err), true);
  } finally {
    ui.busy = false;
    document.body?.classList.remove('is-busy');
  }
}

async function shareText(text, title = CONFIG.APP_NAME) {
  if (!text) return;
  try {
    if (navigator.share) {
      await navigator.share({ title, text });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
  }

  try {
    await navigator.clipboard.writeText(text);
    showToast('Gekopieerd voor WhatsApp.');
  } catch {
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }
}

function syncFantasyDraft() {
  const md = getSelectedMatchday();
  const user = getCurrentUser();
  if (!md || !user) return;
  if (ui.draftMatchdayId === md.id) return;

  ui.draftMatchdayId = md.id;
  const existing = ui.state.fantasyPicks.find(
    (fp) => fp.matchdayId === md.id && fp.managerId === user.id
  );
  if (existing) {
    ui.draftPickedIds = [...existing.pickedPlayerIds];
    ui.draftCaptainId = existing.captainId;
  } else {
    ui.draftPickedIds = [];
    ui.draftCaptainId = null;
  }
}

// ============================================================
// RSVP & Automatische Loting (concurrency-safe met Supabase)
// ============================================================
async function setPlayerRsvp(md, playerId, status) {
  if (!md) return { matchday: null, autoShuffled: false, full: false };
  // Haal eerst de laatste serverstatus op zodat gelijktijdige RSVP's elkaar nooit overschrijven
  const latest = (await store.refreshMatchday(ui.state, md.id)) || md;
  latest.rsvp = latest.rsvp || {};

  if (status === 'yes') {
    if (!latest.attendingPlayerIds.includes(playerId) && latest.attendingPlayerIds.length >= 8) {
      showToast('Er zijn al 8 spelers aanwezig. Zet eerst iemand afwezig om te wisselen.');
      return { matchday: latest, autoShuffled: false, full: true };
    }
    latest.rsvp[playerId] = 'yes';
    if (!latest.attendingPlayerIds.includes(playerId)) {
      latest.attendingPlayerIds = [...latest.attendingPlayerIds, playerId];
    }
  } else if (status === 'no') {
    latest.rsvp[playerId] = 'no';
    latest.attendingPlayerIds = latest.attendingPlayerIds.filter((id) => id !== playerId);
  } else {
    delete latest.rsvp[playerId];
    latest.attendingPlayerIds = latest.attendingPlayerIds.filter((id) => id !== playerId);
  }

  await store.saveMatchday(ui.state, latest);
  const autoShuffled = await maybeAutoShuffle(latest);
  return { matchday: latest, autoShuffled, full: false };
}

/**
 * Start automatisch de loting zodra 8 deelnemers aanwezig hebben bevestigd
 * en Ronde 1 nog niet geloot is voor deze woensdag.
 */
async function maybeAutoShuffle(md) {
  if (!md || md.attendingPlayerIds.length !== 8) return false;
  const hasRound1 = await store.hasRoundMatches(ui.state, md.id, 1);
  if (hasRound1) return false;

  const playersMap = getPlayersMap();
  const attending = md.attendingPlayerIds.map((id) => playersMap.get(id)).filter(Boolean);
  if (attending.length !== 8) return false;

  const result = shuffleBalancedMatches(attending, ui.state.matches, Math.random, ui.state.matchdays);
  const newMatches = result.courts.map((c) => ({
    id: uid('m'),
    matchdayId: md.id,
    roundNumber: 1,
    courtNumber: c.courtNumber,
    teamAIds: c.teamA.map((p) => p.id),
    teamBIds: c.teamB.map((p) => p.id),
    teamARating: c.teamARating,
    teamBRating: c.teamBRating,
    scoreA: null,
    scoreB: null,
    completed: false,
  }));

  await store.replaceRoundMatches(ui.state, md.id, 1, newMatches);
  showToast('8 deelnemers bevestigd — de loting is automatisch gestart.');
  return true;
}

// ============================================================
// Init
// ============================================================
async function init() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => reg.pushManager?.getSubscription?.())
      .then((sub) => {
        ui.pushSubscribed = Boolean(sub);
      })
      .catch(() => {});
  }

  window.addEventListener('keydown', (e) => {
    // Focus trap binnen actieve modal dialog
    if (e.key === 'Tab' && ui.modal) {
      const dialog = document.querySelector('.modal');
      if (dialog) {
        const focusable = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')];
        if (focusable.length > 0) {
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    }

    if (e.key === 'Escape') {
      if (ui.modal) {
        ui.modal = null;
        render();
        restoreFocusAfterModal();
        return;
      }
      if (ui.swapRoundNumber !== null) {
        ui.swapRoundNumber = null;
        ui.swapFirstPlayerId = null;
        render();
        return;
      }
      if (!ui.currentUserId && ui.pinPlayerId) {
        ui.pinPlayerId = null;
        ui.pinBuffer = '';
        ui.pinSetupFirst = null;
        ui.pinError = '';
        render();
      }
    }

    if (!ui.currentUserId && ui.pinPlayerId) {
      if (/^[0-9]$/.test(e.key)) {
        handlePinDigit(e.key);
      } else if (e.key === 'Backspace') {
        ui.pinBuffer = ui.pinBuffer.slice(0, -1);
        ui.pinError = '';
        render();
      }
    }
  });

  window.addEventListener('online', () => {
    ui.isOffline = false;
    reloadData(false, true);
  });
  window.addEventListener('offline', () => {
    ui.isOffline = true;
    render();
  });

  // Stille achtergrond-sync wanneer een speler terugkeert naar de app (max 1x per 30s)
  document.addEventListener('visibilitychange', () => {
    const now = Date.now();
    if (
      document.visibilityState === 'visible' &&
      ui.currentUserId &&
      !ui.busy &&
      !ui.modal &&
      now - ui.lastVisibilitySyncAt > 30000
    ) {
      ui.lastVisibilitySyncAt = now;
      reloadData(false, true);
    }
  });

  await reloadData(true);
}

async function reloadData(initial = false, silent = false) {
  try {
    ui.state = await store.loadAll();
    ui.state.matchdays.sort((a, b) => b.date.localeCompare(a.date));

    // Auto-bootstrap: als een gloednieuwe Supabase-database nog geen speeldagen heeft,
    // maak dan automatisch de eerstvolgende woensdag aan.
    if (ui.state.matchdays.length === 0) {
      const nextWed = getNextWednesdayISO();
      const firstMd = {
        id: uid('md'),
        date: nextWed,
        label: formatMatchdayLabel(nextWed),
        status: 'open',
        attendingPlayerIds: [],
        rsvp: {},
      };
      await store.saveMatchday(ui.state, firstMd);
    } else {
      // Als de nieuwste speeldag al afgerond is (of voorbij), open automatisch de volgende woensdag
      const newest = ui.state.matchdays[0];
      const todayISO = formatLocalISO(new Date());
      if (newest.status === 'completed' || newest.date < todayISO) {
        await ensureNextWednesdayOpen(newest.date);
      }
    }

    if (initial || !ui.selectedMatchdayId) {
      // Kies eerst de dichtstbijzijnde komende open speeldag (>= vandaag), anders de oudste open, anders de nieuwste
      const todayISO = formatLocalISO(new Date());
      const openMds = ui.state.matchdays
        .filter((m) => m.status === 'open')
        .sort((a, b) => a.date.localeCompare(b.date));
      const upcomingOpen = openMds.filter((m) => m.date >= todayISO);
      ui.selectedMatchdayId = upcomingOpen[0]?.id || openMds[0]?.id || ui.state.matchdays[0]?.id || null;
    }

    if (initial) {
      const savedId = getSavedSessionPlayerId();
      if (savedId && getPlayersMap().has(savedId)) {
        ui.currentUserId = savedId;
        syncFantasyDraft();
      }
    }
    render();
    if (!initial && !silent) showToast('Gegevens bijgewerkt.');
  } catch (err) {
    console.error(err);
    if (initial) {
      document.getElementById('app').innerHTML = `
        <div class="loading-screen">
          <h2>Kon gegevens niet laden</h2>
          <p style="max-width:340px;text-align:center;opacity:.85;">${escapeHtml(err.message || err)}</p>
        </div>
      `;
    } else {
      showToast('Kon niet vernieuwen. Controleer je internetverbinding.', true);
    }
  }
}

// ============================================================
// Render Router
// ============================================================
function render() {
  const root = document.getElementById('app');
  if (!ui.state) return;

  const focusSelector = captureFocusDescriptor();
  const prevWinScroll = typeof window !== 'undefined' ? window.scrollY : 0;
  const prevModalScroll = document.querySelector('.modal')?.scrollTop || 0;

  if (!ui.currentUserId) {
    root.innerHTML = renderLoginScreen();
    bindLoginEvents();
    if (focusSelector) document.querySelector(focusSelector)?.focus({ preventScroll: true });
    return;
  }

  syncFantasyDraft();
  const user = getCurrentUser();

  root.innerHTML = `
    <div class="app-shell">
      <a href="#main-content" class="skip-link">Spring naar inhoud</a>
      <header class="top-header">
        <div class="top-header-row">
          <div class="brand">
            <img src="./assets/logo-beekers.png" alt="De Beekers" class="brand-logo" />
            <div>
              <h1>${escapeHtml(CONFIG.APP_NAME)}</h1>
              <div class="brand-sub">${escapeHtml(CONFIG.APP_SUBTITLE)}</div>
            </div>
          </div>
          <div class="header-actions">
            ${ui.state.mode === 'supabase' ? `
              <button class="icon-btn" id="btn-sync" aria-label="Vernieuwen" title="Vernieuwen">${ICONS.refresh}</button>
            ` : ''}
            <button class="user-pill" id="btn-open-settings" aria-label="Profiel en instellingen">
              <span class="avatar avatar-sm" style="background:${safeHexColor(user.avatarColor)}" aria-hidden="true">${initials(user.name)}</span>
              <span>${escapeHtml(user.shortName)}</span>
              ${ICONS.settings}
            </button>
          </div>
        </div>
      </header>

      <main class="main-content" id="main-content">
        ${ui.isOffline ? `<div class="offline-bar" role="status">Geen internetverbinding — wijzigingen worden mogelijk niet direct gesynchroniseerd.</div>` : ''}
        ${ui.activeTab === 'woensdag' ? renderWoensdagTab() : ''}
        ${ui.activeTab === 'fantasy' ? renderFantasyTab() : ''}
        ${ui.activeTab === 'stand' ? renderStandTab() : ''}
        ${ui.activeTab === 'stats' ? renderStatsTab() : ''}
      </main>

      <nav class="bottom-nav" aria-label="Hoofdnavigatie">
        <div class="bottom-nav-inner">
          <button class="nav-btn ${ui.activeTab === 'woensdag' ? 'active' : ''}" data-tab="woensdag" ${ui.activeTab === 'woensdag' ? 'aria-current="page"' : ''}>
            ${ui.activeTab === 'woensdag' ? ICONS_FILLED.calendar : ICONS.calendar}
            <span>Woensdag</span>
          </button>
          <button class="nav-btn ${ui.activeTab === 'fantasy' ? 'active' : ''}" data-tab="fantasy" ${ui.activeTab === 'fantasy' ? 'aria-current="page"' : ''}>
            ${ui.activeTab === 'fantasy' ? ICONS_FILLED.trophy : ICONS.trophy}
            <span>Fantasy</span>
          </button>
          <button class="nav-btn ${ui.activeTab === 'stand' ? 'active' : ''}" data-tab="stand" ${ui.activeTab === 'stand' ? 'aria-current="page"' : ''}>
            ${ui.activeTab === 'stand' ? ICONS_FILLED.chart : ICONS.chart}
            <span>Stand</span>
          </button>
          <button class="nav-btn ${ui.activeTab === 'stats' ? 'active' : ''}" data-tab="stats" ${ui.activeTab === 'stats' ? 'aria-current="page"' : ''}>
            ${ui.activeTab === 'stats' ? ICONS_FILLED.star : ICONS.star}
            <span>Stats</span>
          </button>
        </div>
      </nav>
    </div>
    ${ui.modal ? renderModal() : ''}
  `;

  bindAppEvents();
  if (prevModalScroll && document.querySelector('.modal')) {
    document.querySelector('.modal').scrollTop = prevModalScroll;
  }
  if (prevWinScroll && typeof window !== 'undefined') {
    window.scrollTo({ top: prevWinScroll, behavior: 'instant' });
  }
  if (focusSelector) {
    document.querySelector(focusSelector)?.focus({ preventScroll: true });
  }
}

// ============================================================
// 0. Login & PIN Screen
// ============================================================
function renderLoginScreen() {
  const playersMap = getPlayersMap();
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
            <div class="avatar avatar-lg" style="background:${safeHexColor(p.avatarColor)};margin:0 auto 10px;" aria-hidden="true">${initials(p.name)}</div>
            <h2 style="font-size:20px;">${escapeHtml(p.name)}</h2>
            <p class="muted" style="margin:4px 0 0;">${promptText}</p>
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
      <div class="login-hero">
        <img src="./assets/logo-beekers.png" alt="De Beekers" class="login-logo" />
        <h1 style="font-size:22px;margin:4px 0 2px;letter-spacing:0.04em;">${escapeHtml(CONFIG.APP_NAME)}</h1>
        <p>${escapeHtml(CONFIG.APP_SUBTITLE)}</p>
      </div>
      <div class="login-box">
        <div class="section-label">Aanmelden</div>
        <h2 style="font-size:19px;margin-top:2px;">Wie ben jij?</h2>

        <div class="player-grid">
          ${corePlayers.map((p) => `
            <button class="player-tile" data-login-player="${escapeHtml(p.id)}">
              <span class="avatar" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
              <div>
                <div class="player-tile-name">${escapeHtml(p.name)}</div>
                <div class="player-tile-meta">${p.points} ptn</div>
              </div>
            </button>
          `).join('')}
        </div>

        <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--rg-line);">
          <div class="section-label" style="margin-bottom:8px;">Gasten</div>
          <div class="player-grid" style="margin-top:0;">
            ${guests.map((p) => `
              <button class="player-tile" data-login-player="${escapeHtml(p.id)}">
                <span class="avatar" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
                <div>
                  <div class="player-tile-name">${escapeHtml(p.name)}</div>
                  <div class="player-tile-meta">${p.points} ptn</div>
                </div>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

async function handlePinDigit(digit) {
  if (Date.now() < ui.pinLockedUntil) return;
  if (ui.pinBuffer.length >= 4) return;
  ui.pinBuffer += digit;
  ui.pinError = '';
  render();

  if (ui.pinBuffer.length === 4) {
    const player = getPlayersMap().get(ui.pinPlayerId);
    const entered = ui.pinBuffer;

    if (!player.hasPin) {
      if (!ui.pinSetupFirst) {
        ui.pinSetupFirst = entered;
        ui.pinBuffer = '';
        render();
        return;
      }
      if (ui.pinSetupFirst !== entered) {
        ui.pinSetupFirst = null;
        ui.pinBuffer = '';
        ui.pinError = 'Pincodes kwamen niet overeen. Probeer opnieuw.';
        render();
        return;
      }
      await withAction(async () => {
        await store.setPlayerPin(ui.state, player.id, entered);
        ui.currentUserId = player.id;
        setSavedSessionPlayerId(player.id);
        ui.pinPlayerId = null;
        ui.pinBuffer = '';
        ui.pinSetupFirst = null;
        ui.pinFailedAttempts = 0;
        ui.pinLockedUntil = 0;
        persistPinGuard();
        clearPinLockTimer();
        showToast(`Welkom ${player.shortName}.`);
        render();
      });
      return;
    }

    await withAction(async () => {
      const ok = await store.verifyPlayerPin(ui.state, player.id, entered);
      if (ok) {
        ui.currentUserId = player.id;
        setSavedSessionPlayerId(player.id);
        ui.pinPlayerId = null;
        ui.pinBuffer = '';
        ui.pinFailedAttempts = 0;
        ui.pinLockedUntil = 0;
        persistPinGuard();
        clearPinLockTimer();
        render();
      } else {
        ui.pinBuffer = '';
        ui.pinFailedAttempts += 1;
        if (ui.pinFailedAttempts >= 5) {
          ui.pinLockedUntil = Date.now() + 30000;
          ui.pinFailedAttempts = 0;
          startPinLockCountdown();
        }
        persistPinGuard();
        ui.pinError = 'Verkeerde pincode.';
        render();
      }
    });
  }
}

function bindLoginEvents() {
  document.querySelectorAll('[data-login-player]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.pinPlayerId = btn.dataset.loginPlayer;
      ui.pinBuffer = '';
      ui.pinSetupFirst = null;
      ui.pinError = '';
      render();
    });
  });

  document.getElementById('btn-pin-back')?.addEventListener('click', () => {
    ui.pinPlayerId = null;
    ui.pinBuffer = '';
    ui.pinSetupFirst = null;
    ui.pinError = '';
    render();
  });

  document.getElementById('btn-pin-del')?.addEventListener('click', () => {
    ui.pinBuffer = ui.pinBuffer.slice(0, -1);
    ui.pinError = '';
    render();
  });

  document.querySelectorAll('[data-pin-digit]').forEach((btn) => {
    btn.addEventListener('click', () => handlePinDigit(btn.dataset.pinDigit));
  });
}

// ============================================================
// 1. WOENSDAG TAB (RSVP -> Automatische Loting -> Courts & Awards)
// ============================================================
function renderWoensdagTab() {
  const md = getSelectedMatchday();
  const user = getCurrentUser();
  const playersMap = getPlayersMap();
  const corePlayers = ui.state.players.filter((p) => !p.isReplacement);
  const guestPlayers = ui.state.players.filter((p) => p.isReplacement);

  const dayMatches = md ? ui.state.matches.filter((m) => m.matchdayId === md.id) : [];
  const rounds = [...new Set(dayMatches.map((m) => m.roundNumber))].sort((a, b) => a - b);
  const dayAwards = md ? ui.state.awards.filter((a) => a.matchdayId === md.id) : [];
  const hasAnyScore = dayMatches.some((m) => m.completed);

  const rsvpMap = md?.rsvp || {};
  const myStatus = rsvpMap[user.id] || (md?.attendingPlayerIds.includes(user.id) ? 'yes' : null);
  const attendingCount = md ? md.attendingPlayerIds.length : 0;
  const canShuffle = [4, 6, 8].includes(attendingCount);
  const absentNames = corePlayers
    .filter((p) => rsvpMap[p.id] === 'no')
    .map((p) => p.shortName);

  return `
    <div class="matchday-bar">
      <select class="matchday-select" id="select-matchday" aria-label="Kies speeldag">
        ${ui.state.matchdays.map((m) => `
          <option value="${m.id}" ${m.id === md?.id ? 'selected' : ''}>
            ${escapeHtml(cleanMatchdayLabel(m.label))}
          </option>
        `).join('')}
      </select>
      <button class="btn btn-outline btn-sm" id="btn-new-matchday">+ Woensdag</button>
    </div>

    ${md ? `
      <section class="rsvp-card">
        <div>
          <div class="section-label">Jouw deelname</div>
          <div style="font-weight:700;font-size:15px;margin-top:2px;">
            Speel je mee op ${escapeHtml(cleanMatchdayLabel(md.label).toLowerCase())}?
          </div>
          <div class="muted" style="font-size:12px;margin-top:2px;">
            Zodra 8 spelers aanwezig zijn, start de loting automatisch.
          </div>
        </div>
        <div class="rsvp-toggle" role="group" aria-label="Aanwezigheid bevestigen">
          <button class="rsvp-btn ${myStatus === 'yes' ? 'active-yes' : ''}" data-my-rsvp="yes">Aanwezig</button>
          <button class="rsvp-btn ${myStatus === 'no' ? 'active-no' : ''}" data-my-rsvp="no">Afwezig</button>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <div class="section-label">Aanwezigheid</div>
            <h2 class="card-title">${attendingCount} van 8 spelers bevestigd</h2>
          </div>
          <span class="tag ${canShuffle ? 'tag-green' : 'tag-neutral'}">
            ${attendingCount === 8
              ? 'Compleet'
              : attendingCount === 6
                ? '6/8 · dubbel + enkel'
                : attendingCount === 4
                  ? '4/8 · 1 dubbel'
                  : `Nog ${8 - attendingCount} nodig`}
          </span>
        </div>

        <div class="attendance-grid">
          ${corePlayers.map((p) => {
            const st = rsvpMap[p.id] || (md.attendingPlayerIds.includes(p.id) ? 'yes' : 'pending');
            return `
              <button class="player-chip status-${st}" data-toggle-attend="${p.id}" aria-pressed="${st === 'yes'}">
                <span>${escapeHtml(p.shortName)}</span>
                <span class="chip-pts">${p.points}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${absentNames.length > 0 ? `
          <div class="muted" style="font-size:12px;margin-top:10px;">
            Afwezig: ${escapeHtml(absentNames.join(', '))}
          </div>
        ` : ''}

        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--rg-line);">
          <div class="section-label" style="margin-bottom:8px;">Gasten</div>
          <div class="attendance-list">
            ${guestPlayers.map((p) => {
              const on = md.attendingPlayerIds.includes(p.id);
              return `
                <button class="player-chip ${on ? 'status-yes' : ''}" data-toggle-attend="${p.id}" aria-pressed="${on}">
                  <span>${escapeHtml(p.name)}</span>
                  <span class="chip-pts">${p.points}</span>
                </button>
              `;
            }).join('')}
            <button class="player-chip player-chip-add" id="btn-open-guest-modal">
              + Gast toevoegen
            </button>
          </div>
        </div>
      </section>

      ${rounds.length === 0 ? `
        <section class="card" style="text-align:center;padding:26px 18px;">
          <h3 class="card-title">Wachten op de loting</h3>
          <p class="muted" style="margin:6px 0 0;">
            ${attendingCount === 8
              ? 'Alle 8 spelers zijn bevestigd.'
              : attendingCount === 6
                ? 'Met 6 aanwezige spelers kan je 2 wedstrijden voorstellen (1 dubbel en 1 enkel).'
                : attendingCount === 4
                  ? 'Met 4 aanwezige spelers kan je 1 dubbelwedstrijd voorstellen.'
                  : `De loting start automatisch bij 8 spelers (nu ${attendingCount}/8). Bij 4 of 6 spelers kan je ook handmatig een voorstel maken.`}
          </p>
          ${canShuffle ? `
            <button class="btn btn-clay" style="margin-top:14px;" id="btn-shuffle-round-1">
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
          const isSwapMode = ui.swapRoundNumber === roundNum;

          return `
            <div style="display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;padding:0 2px;gap:8px;flex-wrap:wrap;">
                <div class="section-label">Ronde ${roundNum}</div>
                <div style="display:flex;gap:6px;">
                  <button class="btn ${isSwapMode ? 'btn-clay' : 'btn-outline'} btn-sm" data-toggle-swap="${roundNum}">
                    ${ICONS.swap} ${isSwapMode ? 'Klaar' : 'Wissel'}
                  </button>
                  <button class="btn btn-outline btn-sm" data-reshuffle-round="${roundNum}" ${!canShuffle ? 'disabled' : ''}>
                    Herloot
                  </button>
                </div>
              </div>
              ${isSwapMode ? `
                <div class="tag tag-gold" style="align-self:flex-start;padding:5px 10px;">
                  ${ui.swapFirstPlayerId
                    ? `Kies de 2e speler om te ruilen met ${escapeHtml(playersMap.get(ui.swapFirstPlayerId)?.shortName || '')}`
                    : 'Tik op 2 spelers op de courts om ze te wisselen.'}
                </div>
              ` : ''}
              ${roundMatches.map((m) => renderCourtCard(m, playersMap, isSwapMode)).join('')}
            </div>
          `;
        }).join('')}

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" id="btn-shuffle-next-round" ${!canShuffle ? 'disabled' : ''}>
            + Ronde ${rounds[rounds.length - 1] + 1}
          </button>
          <button class="btn btn-green btn-sm" style="margin-left:auto;" id="btn-share-draw">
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
            return `<button class="btn btn-outline btn-sm" id="btn-open-award-modal">+ Kies 1 award</button>`;
          })()}
        </div>
        ${dayAwards.length === 0 ? `
          <p class="muted" style="margin:0;">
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
              <div style="display:flex;align-items:center;gap:10px;">
                <span style="font-size:20px;" aria-hidden="true">${def.emoji}</span>
                <div>
                  <div style="font-weight:700;font-size:13.5px;">${escapeHtml(def.title)} — <span style="color:var(--rg-clay-dark);">${escapeHtml(p.name)}</span></div>
                  <div class="muted" style="font-size:12px;">
                    ${aw.note ? `"${escapeHtml(aw.note)}" · ` : ''}
                    ${def.fantasyPoints >= 0 ? `+${def.fantasyPoints}` : def.fantasyPoints} pt
                    ${giver ? ` · door ${escapeHtml(giver.shortName)}` : ''}
                  </div>
                </div>
              </div>
              ${canDelete ? `<button class="btn-ghost" data-delete-award="${aw.id}" aria-label="Verwijderen">✕</button>` : ''}
            </div>
          `;
        }).join('')}
      </section>
    ` : ''}
  `;
}

function renderCourtCard(m, playersMap, isSwapMode = false) {
  const teamA = (m.teamAIds || []).map((id) => playersMap.get(id)).filter(Boolean);
  const teamB = (m.teamBIds || []).map((id) => playersMap.get(id)).filter(Boolean);
  const isSingles = teamA.length === 1 && teamB.length === 1;
  const typeLabel = isSingles ? 'Enkel' : 'Dubbel';
  const diff = Math.abs((m.teamARating || 0) - (m.teamBRating || 0));
  const bal = getBalanceBadge(diff);
  const courtTitle =
    m.courtNumber === 1
      ? `Court 1 · ${typeLabel} · Philippe-Chatrier`
      : `Court 2 · ${typeLabel} · Suzanne-Lenglen`;

  const scoreEval = m.completed ? evaluateMatchScore(m) : null;
  const aWon = Boolean(scoreEval?.aWon);
  const bWon = Boolean(scoreEval?.bWon);

  const renderPlayerRow = (p) => {
    const selected = isSwapMode && ui.swapFirstPlayerId === p.id;
    if (isSwapMode) {
      return `
        <button class="court-player-row swap-clickable ${selected ? 'swap-selected' : ''}" data-swap-player="${p.id}" data-swap-round="${m.roundNumber}">
          <span>${escapeHtml(p.shortName)}</span>
          <span class="court-player-pts">${p.points}</span>
        </button>
      `;
    }
    return `
      <div class="court-player-row">
        <span>${escapeHtml(p.shortName)}</span>
        <span class="court-player-pts">${p.points}</span>
      </div>
    `;
  };

  return `
    <div class="court-card">
      <div class="court-lines">
        <div class="court-top">
          <span class="court-name">${courtTitle}</span>
          <span class="court-diff">${bal.label} (Δ${diff})</span>
        </div>

        <div class="court-teams">
          <div class="court-team ${aWon ? 'winner' : ''}">
            ${teamA.map(renderPlayerRow).join('')}
            <div class="court-team-total">
              <span>${isSingles ? 'Speler A' : 'Duo A'}</span>
              <span>${m.teamARating} ptn</span>
            </div>
          </div>

          <div class="court-vs">
            ${m.completed
              ? scoreEval.sets.length > 1
                ? `<div class="score-pill score-pill-multi">${scoreEval.sets.map((s) => `<span>${s.a}–${s.b}</span>`).join('')}</div>`
                : `<div class="score-pill">${scoreEval.sets[0].a} – ${scoreEval.sets[0].b}</div>`
              : `<div class="vs-pill">VS</div>`}
          </div>

          <div class="court-team ${bWon ? 'winner' : ''}">
            ${teamB.map(renderPlayerRow).join('')}
            <div class="court-team-total">
              <span>${isSingles ? 'Speler B' : 'Duo B'}</span>
              <span>${m.teamBRating} ptn</span>
            </div>
          </div>
        </div>

        <div class="court-footer">
          <button class="btn-court" data-edit-score="${m.id}">
            ${m.completed ? 'Score aanpassen' : 'Uitslag invullen'}
          </button>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// 2. FANTASY TAB (Automatische deadline: woensdag 20:00)
// ============================================================
function renderFantasyTab() {
  const md = getSelectedMatchday();
  const playersMap = getPlayersMap();

  if (!md) return `<div class="card"><p class="muted">Geen speeldag gevonden.</p></div>`;

  const closed = isFantasyClosed(md, new Date(), ui.state.matches);
  const deadlineText = getFantasyDeadlineLabel(md, new Date(), ui.state.matches);
  const totalCost = ui.draftPickedIds.reduce(
    (sum, id) => sum + (playersMap.get(id)?.points || 0),
    0
  );
  const remaining = CONFIG.FANTASY_BUDGET - totalCost;
  const pct = Math.min(100, Math.round((totalCost / CONFIG.FANTASY_BUDGET) * 100));
  const validation = validateFantasyPick(ui.draftPickedIds, ui.draftCaptainId, playersMap);

  const user = getCurrentUser();
  const hasDraftConfidence = Boolean(
    user && ui.draftCaptainId === user.id && ui.draftPickedIds.includes(user.id)
  );
  const hasSavedMyPick = ui.state.fantasyPicks.some(
    (fp) => fp.matchdayId === md.id && fp.managerId === user?.id
  );
  const dayPicks = ui.state.fantasyPicks.filter((fp) => fp.matchdayId === md.id);
  const hasSubmittedScores = ui.state.matches.some((m) => m.matchdayId === md.id && m.completed);
  const playerScores = calculateMatchdayPlayerScores(md.id, ui.state.matches, ui.state.awards);
  const scout = computeFantasyScout(
    ui.state.players,
    ui.state.matchdays,
    ui.state.matches,
    ui.state.awards,
    md.attendingPlayerIds
  );

  const sortedPlayers = [...ui.state.players].sort((a, b) => {
    const aAtt = md.attendingPlayerIds.includes(a.id) ? 0 : 1;
    const bAtt = md.attendingPlayerIds.includes(b.id) ? 0 : 1;
    return aAtt - bAtt || b.points - a.points;
  });

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">${escapeHtml(cleanMatchdayLabel(md.label))}</div>
          <h2 class="card-title">
            Jouw Fantasy Ploeg
            ${hasSavedMyPick ? `<span class="tag tag-green" style="margin-left:6px;vertical-align:middle;">Opgeslagen ✓</span>` : ''}
          </h2>
        </div>
        <span class="tag ${closed ? 'tag-clay' : 'tag-green'}">
          ${escapeHtml(deadlineText)}
        </span>
      </div>

      <div class="budget-box">
        <div class="budget-top">
          <div>
            <div style="font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:.06em;">Budget</div>
            <div class="budget-num">${totalCost} / ${CONFIG.FANTASY_BUDGET} ptn</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:.06em;">Spelers (min 2, max ${CONFIG.FANTASY_MAX_SQUAD_SIZE})</div>
            <div class="budget-num">${ui.draftPickedIds.length} / ${CONFIG.FANTASY_MAX_SQUAD_SIZE}</div>
          </div>
        </div>
        <div class="budget-bar-bg">
          <div class="budget-bar-fill ${totalCost > CONFIG.FANTASY_BUDGET ? 'over' : ''}" style="width:${pct}%"></div>
        </div>
        <div style="font-size:12px;margin-top:6px;opacity:.92;">
          ${remaining >= 0
            ? `Nog ${remaining} ptn over · Tik op C voor je kapitein (2x punten)`
            : `Je zit ${Math.abs(remaining)} ptn boven het budget`}
        </div>
        ${hasDraftConfidence ? `
          <div style="font-size:12px;margin-top:4px;font-weight:600;color:#FDE68A;">
            💪 Confidence Booster actief: +${FANTASY_RULES.CONFIDENCE_BOOSTER_BONUS} extra ptn als je speelt!
          </div>
        ` : ''}
        <details class="rules-details">
          <summary>Puntentelling bekijken</summary>
          <div class="rules-mini-grid">
            <span>Gespeeld</span><strong>+${FANTASY_RULES.PLAYED}</strong>
            <span>Winst / Gelijk</span><strong>+${FANTASY_RULES.WIN} / +${FANTASY_RULES.DRAW}</strong>
            <span>Per set / game</span><strong>+${FANTASY_RULES.PER_SET_WON} / +${FANTASY_RULES.PER_GAME_WON}</strong>
            <span>Bagel / Reuzendoder</span><strong>+${FANTASY_RULES.BAGEL_BONUS} / +${FANTASY_RULES.GIANT_KILLER_BONUS}</strong>
            <span>Kapitein / Zelf C</span><strong>2x / +${FANTASY_RULES.CONFIDENCE_BOOSTER_BONUS}</strong>
          </div>
        </details>
      </div>

      ${scout.goldenTip ? `
        <div class="scout-tip-box" role="note">
          <span aria-hidden="true" style="font-size:18px;">💡</span>
          <div>
            <div style="font-weight:700;font-size:12.5px;">Gouden Vorm-Tip: ${escapeHtml(scout.goldenTip.player.name)}</div>
            <div class="muted" style="font-size:11.5px;">
              Gem. <strong>${scout.goldenTip.avgForm} pt</strong> (${scout.goldenTip.sampleWeeks} wk) voor <strong>${scout.goldenTip.player.points} ptn</strong> · Waarde-index <strong>${scout.goldenTip.valueIndex}</strong>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="fantasy-list">
        ${sortedPlayers.map((p) => {
          const picked = ui.draftPickedIds.includes(p.id);
          const isCap = ui.draftCaptainId === p.id;
          const attending = md.attendingPlayerIds.includes(p.id);
          const tooExpensive = !picked && (p.points > remaining || ui.draftPickedIds.length >= CONFIG.FANTASY_MAX_SQUAD_SIZE);
          const livePts = playerScores.get(p.id)?.total;
          const form = scout.metricsById.get(p.id);

          return `
            <div class="fantasy-row ${picked ? 'picked' : ''} ${tooExpensive && !closed ? 'too-expensive' : ''}">
              <button class="fantasy-row-left" data-toggle-fantasy-player="${escapeHtml(p.id)}" ${closed ? 'disabled' : ''}>
                <span class="avatar" style="background:${safeHexColor(p.avatarColor)}" aria-hidden="true">${initials(p.name)}</span>
                <div>
                  <div style="font-weight:600;font-size:13.5px;">
                    ${escapeHtml(p.name)}
                    ${!attending ? `<span class="muted" style="font-weight:400;font-size:11px;">(niet aanwezig)</span>` : ''}
                  </div>
                  <div style="display:flex;gap:6px;align-items:center;margin-top:2px;flex-wrap:wrap;">
                    <span class="tag tag-clay">${p.points} ptn</span>
                    ${p.isReplacement ? `<span class="tag tag-neutral">Gast</span>` : ''}
                    ${form?.sampleWeeks > 0 ? `<span class="muted" style="font-size:11px;">gem. ${form.avgForm} pt</span>` : ''}
                    ${livePts !== undefined ? `<span class="tag tag-green">${livePts} pt</span>` : ''}
                  </div>
                </div>
              </button>

              ${picked ? `
                <button
                  class="captain-btn ${isCap ? 'active' : ''}"
                  data-set-captain="${p.id}"
                  aria-label="Maak ${escapeHtml(p.name)} Kapitein"
                  aria-pressed="${isCap}"
                  title="Kapitein (2x punten)"
                  ${closed ? 'disabled' : ''}
                >C</button>
              ` : `
                <button class="btn btn-outline btn-sm" data-toggle-fantasy-player="${p.id}" ${closed || tooExpensive ? 'disabled' : ''}>
                  Kies
                </button>
              `}
            </div>
          `;
        }).join('')}
      </div>

      ${!closed ? `
        <div style="margin-top:14px;">
          ${!validation.valid ? `<div class="muted" style="margin-bottom:8px;text-align:center;font-size:12px;">${escapeHtml(validation.error)}</div>` : ''}
          <button class="btn btn-clay btn-block" id="btn-save-fantasy" ${!validation.valid ? 'disabled' : ''}>
            Ploeg opslaan
          </button>
        </div>
      ` : ''}
    </section>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">Ploegen (${dayPicks.length})</h2>
      </div>
      ${dayPicks.length === 0 ? `
        <p class="muted" style="margin:0;">Nog geen ploegen ingediend voor deze woensdag.</p>
      ` : !hasSubmittedScores ? `
        <p class="muted" style="margin:0;">
          Ingediend door: <strong>${dayPicks.map((fp) => escapeHtml(playersMap.get(fp.managerId)?.shortName || '')).join(', ')}</strong>.
          Alle ingediende ploegen worden zichtbaar zodra de uitslagen zijn ingevuld.
        </p>
      ` : `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${dayPicks
            .map((fp) => ({
              fp,
              manager: playersMap.get(fp.managerId),
              score: calculateManagerMatchdayScore(fp, playerScores),
            }))
            .sort((a, b) => b.score.total - a.score.total)
            .map(({ fp, manager, score }) => `
              <div style="padding:10px 12px;border:1px solid var(--rg-line);border-radius:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <strong>${escapeHtml(manager?.name || fp.managerId)}</strong>
                  <span class="tag tag-gold">${score.total} ptn</span>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${score.playerDetails.map((d) => {
                    const p = playersMap.get(d.playerId);
                    return `
                      <span class="tag ${d.isCaptain ? 'tag-green' : 'tag-neutral'}">
                        ${d.isCaptain ? '(C) ' : ''}${escapeHtml(p?.shortName || d.playerId)} · ${d.finalPoints}
                      </span>
                    `;
                  }).join('')}
                  ${score.confidenceBoosterPoints > 0 ? `
                    <span class="tag tag-gold">💪 Confidence +${score.confidenceBoosterPoints}</span>
                  ` : ''}
                </div>
                <details class="breakdown-details">
                  <summary>Bekijk puntendetails</summary>
                  <div style="margin-top:6px;display:flex;flex-direction:column;gap:4px;">
                    ${score.playerDetails.map((d) => {
                      const p = playersMap.get(d.playerId);
                      const parts = (playerScores.get(d.playerId)?.breakdown || [])
                        .map((b) => `${b.label} (${b.points >= 0 ? `+${b.points}` : b.points})`)
                        .join(', ');
                      return `<div><strong>${escapeHtml(p?.shortName || d.playerId)}${d.isCaptain ? ' (2x)' : ''}:</strong> ${escapeHtml(parts || '0 pt')}</div>`;
                    }).join('')}
                    ${score.confidenceBoosterPoints > 0 ? `
                      <div><strong>💪 Confidence Booster:</strong> +${score.confidenceBoosterPoints} pt (jezelf als kapitein)</div>
                    ` : ''}
                  </div>
                </details>
              </div>
            `).join('')}
        </div>
      `}
    </section>

    <section class="card">
      <div class="section-label" style="margin-bottom:8px;">Puntentelling</div>
      <div class="muted" style="display:grid;grid-template-columns:1fr auto;gap:6px 12px;font-size:12.5px;">
        <span>Gespeeld</span><strong>+${FANTASY_RULES.PLAYED}</strong>
        <span>Gewonnen match</span><strong>+${FANTASY_RULES.WIN}</strong>
        <span>Gelijkspel</span><strong>+${FANTASY_RULES.DRAW}</strong>
        <span>Per gewonnen set</span><strong>+${FANTASY_RULES.PER_SET_WON}</strong>
        <span>Per gewonnen game</span><strong>+${FANTASY_RULES.PER_GAME_WON}</strong>
        <span>Bagel (6-0)</span><strong>+${FANTASY_RULES.BAGEL_BONUS}</strong>
        <span>Reuzendoder (≥10 ptn verschil)</span><strong>+${FANTASY_RULES.GIANT_KILLER_BONUS}</strong>
        <span>Kapitein (C)</span><strong>2x punten</strong>
        <span>Confidence Booster (jezelf als C)</span><strong>+${FANTASY_RULES.CONFIDENCE_BOOSTER_BONUS}</strong>
        <span>Grappige awards</span><strong>-2 tot +3</strong>
      </div>
    </section>
  `;
}

// ============================================================
// 3. STAND TAB
// ============================================================
function renderStandTab() {
  const fantasyBoard = buildFantasyLeaderboard(
    ui.state.players,
    ui.state.matchdays,
    ui.state.matches,
    ui.state.fantasyPicks,
    ui.state.awards
  );
  const tennisStats = computePlayerStats(
    ui.state.players,
    ui.state.matches,
    ui.state.fantasyPicks,
    ui.state.awards,
    ui.state.matchdays
  );

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">Op het gravel</div>
          <h2 class="card-title">Tennis Klassement</h2>
        </div>
      </div>
      <div class="table-wrap">
        <table class="rg-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Speler</th>
              <th style="text-align:center;">W-G-V</th>
              <th style="text-align:center;">Sets</th>
              <th style="text-align:right;">Win%</th>
              <th style="text-align:right;">Saldo</th>
            </tr>
          </thead>
          <tbody>
            ${tennisStats.map((st, idx) => `
              <tr>
                <td><span class="rank-num">${idx + 1}</span></td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="avatar avatar-sm" style="background:${safeHexColor(st.player.avatarColor)}" aria-hidden="true">${initials(st.player.name)}</span>
                    <span>
                      <strong>${escapeHtml(st.player.shortName)}</strong>
                      ${st.player.isReplacement ? ` <span class="tag tag-neutral" style="font-size:10px;">Gast</span>` : ''}
                    </span>
                  </div>
                </td>
                <td style="text-align:center;">${st.wins}-${st.draws}-${st.losses}</td>
                <td style="text-align:center;" class="muted">${st.setsWon}-${st.setsLost}</td>
                <td style="text-align:right;font-weight:600;color:var(--rg-green);">${st.winPct}%</td>
                <td style="text-align:right;" class="muted">${st.gameDiff > 0 ? `+${st.gameDiff}` : st.gameDiff}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">Seizoen</div>
          <h2 class="card-title">Fantasy Klassement</h2>
        </div>
      </div>
      <div class="table-wrap">
        <table class="rg-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Manager</th>
              <th style="text-align:right;">Laatste</th>
              <th style="text-align:right;">Best</th>
              <th style="text-align:right;">Totaal</th>
            </tr>
          </thead>
          <tbody>
            ${fantasyBoard.map((row, idx) => `
              <tr>
                <td><span class="rank-num ${idx === 0 && row.totalPoints > 0 ? 'rank-1' : ''}">${idx + 1}</span></td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="avatar avatar-sm" style="background:${safeHexColor(row.player.avatarColor)}" aria-hidden="true">${initials(row.player.name)}</span>
                    <strong>${escapeHtml(row.player.shortName)}</strong>
                  </div>
                </td>
                <td style="text-align:right;" class="muted">${row.lastWeekPoints}</td>
                <td style="text-align:right;" class="muted">${row.bestWeek}</td>
                <td style="text-align:right;font-weight:700;color:var(--rg-green);">${row.totalPoints}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

// ============================================================
// 4. STATS TAB
// ============================================================
function renderStatsTab() {
  const playerStats = computePlayerStats(
    ui.state.players,
    ui.state.matches,
    ui.state.fantasyPicks,
    ui.state.awards,
    ui.state.matchdays
  );
  const funnyHighlights = computeFunnyHighlights(playerStats);

  return `
    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">Prijzenkast</div>
          <h2 class="card-title">Hall of Fame</h2>
        </div>
      </div>
      <div class="funny-grid">
        ${funnyHighlights.map((h) => `
          <div class="funny-card">
            <div class="funny-title"><span>${h.emoji}</span><span>${escapeHtml(h.title)}</span></div>
            <div class="muted" style="font-size:11.5px;">${escapeHtml(h.subtitle)}</div>
            <div class="funny-winner">${escapeHtml(h.winner)}</div>
            <div class="funny-metric">${escapeHtml(h.metric)}</div>
          </div>
        `).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div>
          <div class="section-label">Spelers</div>
          <h2 class="card-title">Profielen & partners</h2>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${playerStats.map((st) => `
          <div style="padding:11px 12px;border:1px solid var(--rg-line);border-radius:10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="avatar" style="background:${safeHexColor(st.player.avatarColor)}" aria-hidden="true">${initials(st.player.name)}</span>
                <div>
                  <div style="font-weight:700;font-size:14px;">${escapeHtml(st.player.name)}</div>
                  <div class="muted" style="font-size:12px;">
                    ${st.player.points} ptn · ${st.played} matchen (${st.wins}W / ${st.losses}V)
                  </div>
                </div>
              </div>
              <span class="tag tag-green">${st.winPct}%</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;font-size:12px;color:var(--rg-muted);">
              <span>Sets: <strong>${st.setsWon}–${st.setsLost}</strong></span>
              <span>Beste partner: <strong>${st.bestPartner ? `${escapeHtml(st.bestPartner.player.shortName)} (${st.bestPartner.wins}/${st.bestPartner.played})` : '—'}</strong></span>
              <span>Reeks: <strong>${st.bestStreak}</strong></span>
              <span>Reuzendoder: <strong>${st.giantKillerWins}x</strong></span>
            </div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

// ============================================================
// Modals
// ============================================================
function renderModal() {
  const playersMap = getPlayersMap();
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
          <h2 class="card-title" id="modal-title-score" style="margin-top:2px;">Uitslag invullen</h2>

          <div class="score-teams-header">
            <span style="color:var(--rg-green);">${escapeHtml(namesA)}</span>
            <span class="muted">vs</span>
            <span style="color:var(--rg-clay-dark);text-align:right;">${escapeHtml(namesB)}</span>
          </div>

          <div class="set-editor-list">
            ${sets.map((s, idx) => {
              const done = isCompletedSet(s.a, s.b);
              const isActive = idx === activeIdx;
              return `
                <div class="set-editor-row ${isActive ? 'active' : ''}" data-select-set="${idx}">
                  <div class="set-editor-top">
                    <div style="display:flex;align-items:center;gap:6px;">
                      <strong style="font-size:13px;">Set ${idx + 1}</strong>
                      ${done
                        ? `<span class="tag tag-green" style="font-size:10px;padding:1px 6px;">Afgewerkt</span>`
                        : s.a + s.b > 0
                          ? `<span class="tag tag-neutral" style="font-size:10px;padding:1px 6px;">Onafgewerkt</span>`
                          : ''}
                    </div>
                    ${idx > 0 ? `<button class="btn-ghost" data-remove-set="${idx}" aria-label="Verwijder set ${idx + 1}" style="padding:2px 6px;font-size:13px;">✕</button>` : ''}
                  </div>
                  <div class="score-stepper-grid" style="margin:8px 0 0;">
                    <div class="stepper-box" style="padding:8px;">
                      <div class="stepper-controls" style="margin-top:0;">
                        <button class="stepper-btn" data-step-score="a" data-set-idx="${idx}" data-delta="-1" aria-label="Set ${idx + 1} score A verlagen">−</button>
                        <span class="stepper-val">${s.a}</span>
                        <button class="stepper-btn" data-step-score="a" data-set-idx="${idx}" data-delta="1" aria-label="Set ${idx + 1} score A verhogen">+</button>
                      </div>
                    </div>
                    <div class="muted" style="font-weight:700;">–</div>
                    <div class="stepper-box" style="padding:8px;">
                      <div class="stepper-controls" style="margin-top:0;">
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

          <div class="muted" style="font-size:11px;text-align:center;margin-top:10px;">
            Snelle score voor Set ${activeIdx + 1}
          </div>
          <div class="preset-row" aria-label="Snelle scores" style="margin-top:6px;">
            ${[[6, 4], [6, 3], [6, 2], [6, 0], [7, 5], [7, 6], [4, 6], [3, 6]].map(([a, b]) => `
              <button class="preset-btn" data-preset-score="${a}-${b}">${a}–${b}</button>
            `).join('')}
          </div>

          ${sets.length < 3 ? `
            <button class="btn btn-outline btn-sm btn-block" id="btn-add-set" style="margin-top:10px;">
              + Set ${sets.length + 1} toevoegen (optioneel)
            </button>
          ` : ''}

          <div class="score-summary-bar">
            <div><strong>${formatMatchScore({ sets: previewSets }, ', ')}</strong> · ${preview.gamesA}–${preview.gamesB} games · ${preview.setsWonA}–${preview.setsWonB} sets</div>
            <div style="color:var(--rg-green);font-weight:700;margin-top:2px;">${escapeHtml(outcomeLabel)}</div>
          </div>

          <div style="display:flex;gap:8px;margin-top:12px;">
            <button class="btn btn-outline" style="flex:1;" id="btn-close-modal">Annuleer</button>
            <button class="btn btn-clay" style="flex:2;" id="btn-confirm-score">Opslaan</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'award') {
    const md = getSelectedMatchday();
    const eligiblePlayers = md?.attendingPlayerIds?.length
      ? ui.state.players.filter((p) => md.attendingPlayerIds.includes(p.id))
      : ui.state.players;

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-award">
          <h2 class="card-title" id="modal-title-award" style="margin-bottom:4px;">Award uitreiken</h2>
          <p class="muted" style="margin:0 0 12px;font-size:12px;">Je mag 1 award per woensdag kiezen — kies dus wijs!</p>
          <div class="form-field">
            <label for="award-key-select">Award</label>
            <select id="award-key-select">
              ${FUNNY_AWARDS.map((a) => `
                <option value="${a.key}">${a.emoji} ${escapeHtml(a.title)} (${a.fantasyPoints >= 0 ? `+${a.fantasyPoints}` : a.fantasyPoints} pt)</option>
              `).join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="award-player-select">Speler (aanwezig)</label>
            <select id="award-player-select">
              ${eligiblePlayers.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="award-note-input">Toelichting (optioneel)</label>
            <input type="text" id="award-note-input" maxlength="140" placeholder="bv. dubbele fout op matchpunt" />
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-outline" style="flex:1;" id="btn-close-modal">Annuleer</button>
            <button class="btn btn-clay" style="flex:2;" id="btn-confirm-award">Uitreiken</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'addGuest') {
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-guest">
          <h2 class="card-title" id="modal-title-guest" style="margin-bottom:4px;">Gast toevoegen</h2>
          <p class="muted" style="margin:0 0 14px;">Het puntenaantal is optioneel (standaard ${CONFIG.DEFAULT_GUEST_POINTS} ptn).</p>
          <div class="form-field">
            <label for="guest-name-input">Naam *</label>
            <input type="text" id="guest-name-input" maxlength="40" placeholder="bv. Pieter Peeters" />
          </div>
          <div class="form-field">
            <label for="guest-pts-input">Punten (optioneel)</label>
            <input type="number" id="guest-pts-input" min="1" max="100" placeholder="${CONFIG.DEFAULT_GUEST_POINTS}" />
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-outline" style="flex:1;" id="btn-close-modal">Annuleer</button>
            <button class="btn btn-clay" style="flex:2;" id="btn-confirm-add-guest">Toevoegen</button>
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
          <h2 class="card-title" id="modal-title-md" style="margin-bottom:12px;">Nieuwe woensdagavond</h2>
          <div class="form-field">
            <label for="new-md-date">Datum</label>
            <input type="date" id="new-md-date" value="${defaultDate}" />
          </div>
          <p class="muted" style="font-size:12px;margin:0 0 14px;">
            Spelers kunnen zich daarna op Aanwezig of Afwezig zetten. De Fantasy sluit automatisch om 20:00.
          </p>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-outline" style="flex:1;" id="btn-close-modal">Annuleer</button>
            <button class="btn btn-green" style="flex:2;" id="btn-confirm-new-md">Aanmaken</button>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'settings') {
    const user = getCurrentUser();
    const syncTime = ui.state.lastSyncedAt
      ? new Date(ui.state.lastSyncedAt).toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })
      : '—';

    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title-settings">
          <div class="card-header">
            <h2 class="card-title" id="modal-title-settings">Profiel & beheer</h2>
            <button class="btn btn-outline btn-sm" id="btn-close-modal">Sluiten</button>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;padding:12px;background:var(--rg-bg);border-radius:10px;margin-bottom:16px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="avatar" style="background:${safeHexColor(user.avatarColor)}" aria-hidden="true">${initials(user.name)}</span>
              <div>
                <strong>${escapeHtml(user.name)}</strong>
                <div class="muted" style="font-size:12px;">${user.points} ptn${user.isAdmin ? ' · Beheerder' : ''}</div>
              </div>
            </div>
            <button class="btn btn-outline btn-sm" id="btn-logout">Uitloggen</button>
          </div>

          <div style="border-top:1px solid var(--rg-line);padding-top:14px;margin-bottom:14px;">
            <div class="section-label" style="margin-bottom:8px;">Gast toevoegen</div>
            <div style="display:flex;gap:8px;">
              <input type="text" id="add-sub-name" maxlength="40" placeholder="Naam gast" aria-label="Naam gast" style="flex:2;padding:8px 10px;border-radius:8px;border:1px solid var(--rg-line);" />
              <input type="number" id="add-sub-pts" min="1" max="100" placeholder="Ptn (10)" aria-label="Punten (optioneel)" style="width:80px;padding:8px 10px;border-radius:8px;border:1px solid var(--rg-line);" />
              <button class="btn btn-green btn-sm" id="btn-add-sub">Toevoegen</button>
            </div>
          </div>

          ${user.isAdmin ? `
            <div style="border-top:1px solid var(--rg-line);padding-top:14px;margin-bottom:14px;">
              <div class="section-label" style="margin-bottom:8px;">Spelerpunten & pincode</div>
              <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;">
                ${ui.state.players.map((p) => {
                  const tsId = safeTennisStatsId(p.tennisstatsId || DEFAULT_PLAYERS_BY_ID.get(p.id)?.tennisstatsId);
                  return `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:13px;">
                      <span style="font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                        ${escapeHtml(p.name)}${p.isReplacement ? ' <span class="muted" style="font-size:11px;">(gast)</span>' : ''}
                        <span class="pin-status-dot ${p.hasPin ? 'is-set' : ''}" title="${p.hasPin ? 'PIN ingesteld' : 'Nog geen PIN'}" aria-label="${p.hasPin ? 'PIN ingesteld' : 'Nog geen PIN'}"></span>
                      </span>
                      ${tsId ? `<a href="https://tennisstats.be/speler/${tsId}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" title="Bekijk enkel-klassement op tennisstats.be">Enkel ↗</a>` : ''}
                      <input type="number" value="${p.points}" min="1" max="100" data-edit-pts="${escapeHtml(p.id)}" aria-label="Punten van ${escapeHtml(p.name)}" style="width:54px;padding:5px;border-radius:6px;border:1px solid var(--rg-line);text-align:center;" />
                      <button class="btn btn-outline btn-sm" data-reset-pin="${escapeHtml(p.id)}" ${ui.state.mode === 'supabase' ? 'title="PIN-reset verloopt veilig via Supabase SQL Editor"' : ''}>Reset PIN</button>
                      ${p.isReplacement ? `<button class="btn-ghost" data-delete-guest="${escapeHtml(p.id)}" aria-label="Verwijder gast ${escapeHtml(p.name)}" title="Verwijder gast">✕</button>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div style="border-top:1px solid var(--rg-line);padding-top:12px;margin-bottom:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
              <div class="section-label">Meldingen (maandagavond)</div>
              <span class="tag ${ui.pushSubscribed ? 'tag-green' : 'tag-neutral'}">${ui.pushSubscribed ? 'Aan op toestel' : 'Uit'}</span>
            </div>
            <p class="muted" style="font-size:12px;margin:0 0 8px;">
              Ontvang maandagavond om 19:00 een melding om je aanwezigheid voor woensdag te bevestigen (op iPhone: zet de app eerst op je beginscherm).
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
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

          <div style="border-top:1px solid var(--rg-line);padding-top:12px;display:flex;flex-direction:column;gap:8px;">
            <div class="muted" style="font-size:12px;">
              Modus: ${ui.state.mode === 'supabase' ? 'Supabase Live' : 'Lokaal (Demo)'} · Sync: ${syncTime}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" id="btn-export-backup">Download backup</button>
              ${ui.state.mode === 'local' ? `<button class="btn btn-outline btn-sm" id="btn-reset-demo">Demo resetten</button>` : ''}
            </div>
            <p class="muted" style="font-size:11px;margin:4px 0 0;">
              Privacy: enkel spelersnamen, scores en Fantasy-keuzes voor de tennisgroep. Geen e-mails of tracking.
            </p>
          </div>
        </div>
      </div>
    `;
  }

  if (type === 'confirm') {
    return `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="modal-title-confirm">
          <h2 class="card-title" id="modal-title-confirm" style="margin-bottom:6px;">${escapeHtml(payload.title)}</h2>
          <p class="muted" style="margin:0 0 16px;">${escapeHtml(payload.message)}</p>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-outline" style="flex:1;" id="btn-close-modal">Annuleer</button>
            <button class="btn ${payload.confirmTone || 'btn-clay'}" style="flex:1;" id="btn-confirm-dialog">${escapeHtml(payload.confirmLabel || 'Bevestigen')}</button>
          </div>
        </div>
      </div>
    `;
  }

  return '';
}

// ============================================================
// Event Handlers
// ============================================================
function bindAppEvents() {
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.activeTab = btn.dataset.tab;
      ui.swapRoundNumber = null;
      ui.swapFirstPlayerId = null;
      render();
    });
  });

  document.getElementById('btn-sync')?.addEventListener('click', () => reloadData(false));

  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    ui.modal = { type: 'settings', payload: {} };
    render();
  });

  document.getElementById('select-matchday')?.addEventListener('change', (e) => {
    ui.selectedMatchdayId = e.target.value;
    ui.draftMatchdayId = null;
    ui.swapRoundNumber = null;
    ui.swapFirstPlayerId = null;
    syncFantasyDraft();
    render();
  });

  // Persoonlijke RSVP (Aanwezig / Afwezig) -> triggert automatische loting bij 8!
  document.querySelectorAll('[data-my-rsvp]').forEach((btn) => {
    btn.addEventListener('click', () =>
      withAction(async () => {
        const md = getSelectedMatchday();
        const user = getCurrentUser();
        const status = btn.dataset.myRsvp;
        const result = await setPlayerRsvp(md, user.id, status);
        if (status === 'yes' && !result.autoShuffled && !result.full) {
          showToast('Je staat op Aanwezig.');
        } else if (status === 'no') {
          showToast('Je staat op Afwezig.');
        }
        render();
      })
    );
  });

  // Toggle speler in de lijst (voor clubbeheer of gasten) -> triggert ook automatische loting bij 8!
  document.querySelectorAll('[data-toggle-attend]').forEach((btn) => {
    btn.addEventListener('click', () =>
      withAction(async () => {
        const md = getSelectedMatchday();
        if (!md) return;
        const pid = btn.dataset.toggleAttend;
        const isYes = md.attendingPlayerIds.includes(pid);
        await setPlayerRsvp(md, pid, isYes ? 'no' : 'yes');
        render();
      })
    );
  });

  // Gast toevoegen modal
  document.getElementById('btn-open-guest-modal')?.addEventListener('click', () => {
    ui.modal = { type: 'addGuest', payload: {} };
    render();
    document.getElementById('guest-name-input')?.focus();
  });

  document.getElementById('btn-confirm-add-guest')?.addEventListener('click', () =>
    withAction(async () => {
      const name = document.getElementById('guest-name-input')?.value.trim() || '';
      const rawPts = document.getElementById('guest-pts-input')?.value ?? '';
      if (!name) {
        showToast('Vul eerst de naam van de gast in.', true);
        return;
      }
      const newGuest = await store.addReplacementPlayer(ui.state, name, rawPts);
      const md = getSelectedMatchday();
      ui.modal = null;
      showToast(`${newGuest.name} (${newGuest.points} ptn) toegevoegd.`);
      if (md && md.attendingPlayerIds.length < 8) {
        await setPlayerRsvp(md, newGuest.id, 'yes');
      }
      render();
    })
  );

  // Nieuwe woensdag
  document.getElementById('btn-new-matchday')?.addEventListener('click', () => {
    ui.modal = { type: 'newMatchday', payload: {} };
    render();
  });

  document.getElementById('btn-confirm-new-md')?.addEventListener('click', () =>
    withAction(async () => {
      const dateVal = document.getElementById('new-md-date').value;
      if (!dateVal) return;
      const duplicate = ui.state.matchdays.find((m) => m.date === dateVal);
      if (duplicate) {
        ui.selectedMatchdayId = duplicate.id;
        ui.draftMatchdayId = null;
        ui.modal = null;
        showToast('Deze speeldag bestaat al en is nu geselecteerd.');
        render();
        return;
      }
      const md = {
        id: uid('md'),
        date: dateVal,
        label: formatMatchdayLabel(dateVal),
        status: 'open',
        attendingPlayerIds: [],
        rsvp: {},
      };
      const saved = await store.saveMatchday(ui.state, md);
      ui.state.matchdays.sort((a, b) => b.date.localeCompare(a.date));
      ui.selectedMatchdayId = saved.id;
      ui.draftMatchdayId = null;
      ui.modal = null;
      showToast(`${saved.label} aangemaakt.`);
      render();
    })
  );

  // Handmatig / opnieuw loten
  async function runShuffle(roundNumber) {
    await withAction(async () => {
      const md = getSelectedMatchday();
      const count = md?.attendingPlayerIds?.length || 0;
      if (!md || ![4, 6, 8].includes(count)) {
        showToast('Er zijn 4, 6 of 8 aanwezige spelers nodig om te loten.');
        return;
      }
      const playersMap = getPlayersMap();
      const attending = md.attendingPlayerIds.map((id) => playersMap.get(id)).filter(Boolean);
      const result = shuffleBalancedMatches(attending, ui.state.matches, Math.random, ui.state.matchdays);

      const newMatches = result.courts.map((c) => ({
        id: uid('m'),
        matchdayId: md.id,
        roundNumber,
        courtNumber: c.courtNumber,
        teamAIds: c.teamA.map((p) => p.id),
        teamBIds: c.teamB.map((p) => p.id),
        teamARating: c.teamARating,
        teamBRating: c.teamBRating,
        scoreA: null,
        scoreB: null,
        completed: false,
      }));

      await store.replaceRoundMatches(ui.state, md.id, roundNumber, newMatches);
      ui.swapRoundNumber = null;
      ui.swapFirstPlayerId = null;
      const modeSuffix =
        count === 4 ? ' (1 dubbel)' : count === 6 ? ' (1 dubbel + 1 enkel)' : '';
      showToast(`Ronde ${roundNumber} geloot${modeSuffix}.`);
      render();
    });
  }

  document.getElementById('btn-shuffle-round-1')?.addEventListener('click', () => runShuffle(1));
  document.getElementById('btn-shuffle-next-round')?.addEventListener('click', () => {
    const md = getSelectedMatchday();
    const rounds = ui.state.matches
      .filter((m) => m.matchdayId === md.id)
      .map((m) => m.roundNumber);
    const nextRound = rounds.length ? Math.max(...rounds) + 1 : 1;
    runShuffle(nextRound);
  });
  document.querySelectorAll('[data-reshuffle-round]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const roundNum = Number(btn.dataset.reshuffleRound);
      const md = getSelectedMatchday();
      const hasScores = ui.state.matches.some(
        (m) => m.matchdayId === md?.id && m.roundNumber === roundNum && m.completed
      );
      if (hasScores) {
        openConfirmModal({
          title: `Ronde ${roundNum} opnieuw loten?`,
          message: 'Er zijn al uitslagen ingevuld voor deze ronde. Opnieuw loten wist die scores.',
          confirmLabel: 'Ja, opnieuw loten',
          onConfirm: () => runShuffle(roundNum),
        });
      } else {
        runShuffle(roundNum);
      }
    });
  });

  // Handmatig wisselen
  document.querySelectorAll('[data-toggle-swap]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = Number(btn.dataset.toggleSwap);
      if (ui.swapRoundNumber === r) {
        ui.swapRoundNumber = null;
        ui.swapFirstPlayerId = null;
      } else {
        ui.swapRoundNumber = r;
        ui.swapFirstPlayerId = null;
      }
      render();
    });
  });

  document.querySelectorAll('[data-swap-player]').forEach((btn) => {
    btn.addEventListener('click', () =>
      withAction(async () => {
        const pid = btn.dataset.swapPlayer;
        const roundNum = Number(btn.dataset.swapRound);
        if (!ui.swapFirstPlayerId) {
          ui.swapFirstPlayerId = pid;
          render();
          return;
        }
        if (ui.swapFirstPlayerId === pid) {
          ui.swapFirstPlayerId = null;
          render();
          return;
        }

        const md = getSelectedMatchday();
        const roundMatches = ui.state.matches.filter(
          (m) => m.matchdayId === md.id && m.roundNumber === roundNum
        );
        const swapped = swapPlayersInRound(
          roundMatches,
          ui.swapFirstPlayerId,
          pid,
          getPlayersMap()
        );
        await store.replaceRoundMatches(ui.state, md.id, roundNum, swapped);
        ui.swapFirstPlayerId = null;
        showToast('Spelers omgewisseld.');
        render();
      })
    );
  });

  // WhatsApp Share
  document.getElementById('btn-share-draw')?.addEventListener('click', () => {
    const md = getSelectedMatchday();
    const dayMatches = ui.state.matches.filter((m) => m.matchdayId === md.id);
    const text = formatDrawForWhatsApp(md, dayMatches, getPlayersMap());
    shareText(text, `Loting ${md.label}`);
  });

  document.getElementById('btn-share-recap')?.addEventListener('click', () => {
    const md = getSelectedMatchday();
    const dayMatches = ui.state.matches.filter((m) => m.matchdayId === md.id);
    const dayAwards = ui.state.awards.filter((a) => a.matchdayId === md.id);
    const board = buildFantasyLeaderboard(
      ui.state.players,
      ui.state.matchdays,
      ui.state.matches,
      ui.state.fantasyPicks,
      ui.state.awards
    );
    const text = formatRecapForWhatsApp(md, dayMatches, dayAwards, board, getPlayersMap());
    shareText(text, `Uitslagen ${md.label}`);
  });

  // Score modal
  document.querySelectorAll('[data-edit-score]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = ui.state.matches.find((x) => x.id === btn.dataset.editScore);
      if (!m) return;
      const initialSets = m.completed
        ? getMatchSets(m).map((s) => ({ ...s }))
        : [{ a: 6, b: 4 }];
      ui.modal = {
        type: 'score',
        payload: { matchId: m.id, sets: initialSets, activeSetIdx: initialSets.length - 1 },
      };
      render();
    });
  });

  // Awards
  document.getElementById('btn-open-award-modal')?.addEventListener('click', () => {
    ui.modal = { type: 'award', payload: {} };
    render();
  });
  document.querySelectorAll('[data-delete-award]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const awardId = btn.dataset.deleteAward;
      openConfirmModal({
        title: 'Award verwijderen?',
        message: 'Weet je zeker dat je deze award wilt verwijderen? Fantasy-punten worden automatisch herberekend.',
        confirmLabel: 'Verwijderen',
        onConfirm: () =>
          withAction(async () => {
            await store.deleteAward(ui.state, awardId);
            showToast('Award verwijderd.');
            render();
          }),
      });
    });
  });

  // Fantasy Squad Selection
  document.querySelectorAll('[data-toggle-fantasy-player]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.toggleFantasyPlayer;
      if (ui.draftPickedIds.includes(pid)) {
        ui.draftPickedIds = ui.draftPickedIds.filter((id) => id !== pid);
        if (ui.draftCaptainId === pid) {
          ui.draftCaptainId = ui.draftPickedIds[0] || null;
        }
      } else {
        if (ui.draftPickedIds.length >= CONFIG.FANTASY_MAX_SQUAD_SIZE) return;
        ui.draftPickedIds = [...ui.draftPickedIds, pid];
        if (!ui.draftCaptainId) ui.draftCaptainId = pid;
      }
      render();
    });
  });

  document.querySelectorAll('[data-set-captain]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      ui.draftCaptainId = btn.dataset.setCaptain;
      render();
    });
  });

  document.getElementById('btn-save-fantasy')?.addEventListener('click', () =>
    withAction(async () => {
      const md = getSelectedMatchday();
      if (isFantasyClosed(md, new Date(), ui.state.matches)) {
        showToast('Fantasy is gesloten (woensdag 20:00).', true);
        render();
        return;
      }
      const user = getCurrentUser();
      const check = validateFantasyPick(ui.draftPickedIds, ui.draftCaptainId, getPlayersMap());
      if (!check.valid) {
        showToast(check.error, true);
        return;
      }
      const existing = ui.state.fantasyPicks.find(
        (fp) => fp.matchdayId === md.id && fp.managerId === user.id
      );
      await store.saveFantasyPick(ui.state, {
        id: existing ? existing.id : uid('fp'),
        matchdayId: md.id,
        managerId: user.id,
        pickedPlayerIds: [...ui.draftPickedIds],
        captainId: ui.draftCaptainId,
        totalCost: check.totalCost,
      });
      showToast('Fantasy ploeg opgeslagen.');
      render();
    })
  );

  // Modal close & actions
  document.getElementById('btn-close-modal')?.addEventListener('click', () => {
    ui.modal = null;
    render();
    restoreFocusAfterModal();
  });
  document.getElementById('btn-confirm-dialog')?.addEventListener('click', async () => {
    const fn = ui.modal?.payload?.onConfirm;
    ui.modal = null;
    ui.lastModalTriggerSelector = null;
    render();
    if (fn) await fn();
  });
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') {
      ui.modal = null;
      render();
      restoreFocusAfterModal();
    }
  });

  document.querySelectorAll('[data-select-set]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      ui.modal.payload.activeSetIdx = Number(el.dataset.selectSet);
      render();
    });
  });

  document.getElementById('btn-add-set')?.addEventListener('click', () => {
    const sets = ui.modal.payload.sets;
    if (sets.length >= 3) return;
    sets.push({ a: 0, b: 0 });
    ui.modal.payload.activeSetIdx = sets.length - 1;
    render();
  });

  document.querySelectorAll('[data-remove-set]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.removeSet);
      const sets = ui.modal.payload.sets;
      if (idx > 0 && idx < sets.length) {
        sets.splice(idx, 1);
        ui.modal.payload.activeSetIdx = Math.min(ui.modal.payload.activeSetIdx, sets.length - 1);
        render();
      }
    });
  });

  document.querySelectorAll('[data-preset-score]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [a, b] = btn.dataset.presetScore.split('-').map(Number);
      const sets = ui.modal.payload.sets;
      const idx = Math.min(ui.modal.payload.activeSetIdx ?? 0, sets.length - 1);
      sets[idx] = { a, b };
      render();
    });
  });

  document.querySelectorAll('[data-step-score]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const side = btn.dataset.stepScore;
      const idx = Number(btn.dataset.setIdx ?? 0);
      const delta = Number(btn.dataset.delta);
      const sets = ui.modal.payload.sets;
      if (!sets[idx]) return;
      ui.modal.payload.activeSetIdx = idx;
      if (side === 'a') {
        sets[idx].a = Math.max(0, Math.min(20, sets[idx].a + delta));
      } else {
        sets[idx].b = Math.max(0, Math.min(20, sets[idx].b + delta));
      }
      render();
    });
  });

  document.getElementById('btn-confirm-score')?.addEventListener('click', () =>
    withAction(async () => {
      const { matchId, sets } = ui.modal.payload;
      // Verwijder eventuele lege (0-0) extra sets aan het einde
      const finalSets = sets.filter((s, idx) => idx === 0 || s.a > 0 || s.b > 0);
      const droppedEmpty = finalSets.length < sets.length;
      const evalRes = evaluateMatchScore({ sets: finalSets });
      await store.saveMatchScore(ui.state, matchId, evalRes.gamesA, evalRes.gamesB, finalSets);
      ui.modal = null;

      const scoreText = formatMatchScore({ sets: finalSets }, ', ');
      const emptyNote = droppedEmpty ? ' (lege extra set overgeslagen)' : '';
      // Controleer of alle wedstrijden van deze woensdag een uitslag hebben -> open volgende woensdag!
      const md = getSelectedMatchday();
      const dayMatches = md ? ui.state.matches.filter((m) => m.matchdayId === md.id) : [];
      if (md && dayMatches.length >= 1 && dayMatches.every((m) => m.completed)) {
        if (md.status !== 'completed') {
          md.status = 'completed';
          await store.saveMatchday(ui.state, md);
        }
        await ensureNextWednesdayOpen(md.date);
        showToast(`Score opgeslagen (${scoreText})${emptyNote}. Volgende woensdag staat open!`);
      } else {
        showToast(`Score opgeslagen (${scoreText})${emptyNote}.`);
      }
      render();
    })
  );

  document.getElementById('btn-confirm-award')?.addEventListener('click', () =>
    withAction(async () => {
      const md = getSelectedMatchday();
      const user = getCurrentUser();
      if (!md.attendingPlayerIds.includes(user.id)) {
        showToast('Alleen aanwezige spelers mogen een award uitreiken.', true);
        return;
      }
      const alreadyVoted = ui.state.awards.some(
        (a) => a.matchdayId === md.id && a.awardedBy === user.id
      );
      if (alreadyVoted) {
        showToast('Je hebt al 1 award uitgereikt voor deze woensdag.', true);
        return;
      }
      const awardKey = document.getElementById('award-key-select').value;
      const playerId = document.getElementById('award-player-select').value;
      if (md.attendingPlayerIds.length > 0 && !md.attendingPlayerIds.includes(playerId)) {
        showToast('Deze speler is niet meer aanwezig op deze speeldag.', true);
        return;
      }
      const note = document.getElementById('award-note-input').value.trim();
      await store.addAward(ui.state, {
        id: uid('aw'),
        matchdayId: md.id,
        awardKey,
        playerId,
        awardedBy: user.id,
        note,
      });
      ui.modal = null;
      showToast('Award uitgereikt.');
      render();
    })
  );

  document.getElementById('btn-enable-push')?.addEventListener('click', () =>
    withAction(async () => {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        showToast('Meldingen worden op deze browser niet ondersteund. Op iPhone: zet de app eerst op je beginscherm.', true);
        return;
      }
      if (!CONFIG.VAPID_PUBLIC_KEY) {
        showToast('Push-sleutel (VAPID_PUBLIC_KEY) is nog niet ingesteld in config.js.', true);
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        showToast('Meldingen zijn geweigerd in je browserinstellingen.', true);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(CONFIG.VAPID_PUBLIC_KEY),
      });
      await store.savePushSubscription(getCurrentUser().id, sub);
      ui.pushSubscribed = true;
      showToast('Maandagavond melding staat aan!');
      render();
    })
  );

  document.getElementById('btn-disable-push')?.addEventListener('click', () =>
    withAction(async () => {
      if (!('serviceWorker' in navigator)) {
        showToast('Geen actieve meldingen gevonden.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) {
        ui.pushSubscribed = false;
        showToast('Meldingen stonden al uit op dit toestel.');
        render();
        return;
      }
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      await store.deletePushSubscription(endpoint);
      ui.pushSubscribed = false;
      showToast('Maandagavond meldingen staan uit.');
      render();
    })
  );

  // Settings actions
  document.getElementById('btn-logout')?.addEventListener('click', () => {
    setSavedSessionPlayerId(null);
    ui.currentUserId = null;
    ui.modal = null;
    ui.draftMatchdayId = null;
    render();
  });

  document.getElementById('btn-add-sub')?.addEventListener('click', () =>
    withAction(async () => {
      const nameEl = document.getElementById('add-sub-name');
      const ptsEl = document.getElementById('add-sub-pts');
      const name = nameEl.value.trim();
      if (!name) {
        showToast('Vul eerst de naam van de gast in.', true);
        return;
      }
      const added = await store.addReplacementPlayer(ui.state, name, ptsEl.value);
      const md = getSelectedMatchday();
      if (md && md.attendingPlayerIds.length < 8) {
        await setPlayerRsvp(md, added.id, 'yes');
      }
      showToast(`${added.name} (${added.points} ptn) toegevoegd.`);
      render();
    })
  );

  document.querySelectorAll('[data-edit-pts]').forEach((input) => {
    input.addEventListener('change', () =>
      withAction(async () => {
        const pid = input.dataset.editPts;
        const pts = Math.max(1, Math.min(100, Number(input.value) || 5));
        await store.updatePlayerPoints(ui.state, pid, pts);
        showToast('Spelerpunten bijgewerkt.');
        render();
      })
    );
  });

  document.querySelectorAll('[data-reset-pin]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.resetPin;
      const p = getPlayersMap().get(pid);
      if (ui.state.mode === 'supabase') {
        openConfirmModal({
          title: 'PIN veilig resetten via SQL',
          message: `Om overnames te voorkomen staat publieke PIN-reset uit. Voer in Supabase SQL Editor uit: select reset_player_pin('${pid}');`,
          confirmLabel: 'Begrepen',
          confirmTone: 'btn-green',
          onConfirm: () => {},
        });
        return;
      }
      openConfirmModal({
        title: `Pincode van ${p?.shortName || pid} resetten?`,
        message: 'De speler moet bij de volgende aanmelding een nieuwe 4-cijferige pincode kiezen.',
        confirmLabel: 'Reset PIN',
        onConfirm: () =>
          withAction(async () => {
            await store.resetPlayerPin(ui.state, pid);
            showToast(`Pincode van ${p?.shortName || pid} gereset.`);
            render();
          }),
      });
    });
  });

  document.querySelectorAll('[data-delete-guest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.deleteGuest;
      const p = getPlayersMap().get(pid);
      openConfirmModal({
        title: `${p?.name || 'Gast'} verwijderen?`,
        message: 'Deze gastspeler wordt verwijderd uit de lijst en eventuele openstaande RSVP’s.',
        confirmLabel: 'Verwijderen',
        onConfirm: () =>
          withAction(async () => {
            await store.deleteGuestPlayer(ui.state, pid);
            showToast(`${p?.name || 'Gast'} verwijderd.`);
            render();
          }),
      });
    });
  });

  document.getElementById('btn-export-backup')?.addEventListener('click', () => {
    const json = exportStateBackup(ui.state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `de-beekers-backup-${formatLocalISO(new Date())}.json`;
    a.click();
    // Uitstellen zodat iOS Safari de download niet voortijdig annuleert
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backup gedownload.');
  });

  document.getElementById('btn-reset-demo')?.addEventListener('click', () => {
    ui.state = { mode: 'local', lastSyncedAt: new Date().toISOString(), ...resetLocalDemoData() };
    ui.selectedMatchdayId =
      ui.state.matchdays.find((m) => m.status === 'open')?.id || ui.state.matchdays[0]?.id;
    ui.draftMatchdayId = null;
    ui.modal = null;
    showToast('Demo-data hersteld.');
    render();
  });
}

init();
