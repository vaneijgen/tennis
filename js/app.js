// De Beekers — App Controller (state, lifecycle, sync & event wiring)
import { CONFIG } from './config.js';
import {
  FUNNY_AWARDS,
  addDaysISO,
  formatLocalISO,
  formatMatchdayLabel,
  getNextWednesdayISO,
  parseISODate,
} from './data/defaultData.js';
import {
  buildFantasyLeaderboard,
  getFantasyBudget,
  hasFantasyDraft,
  isFantasyClosed,
  validateFantasyPick,
} from './fantasy.js';
import {
  evaluateMatchScore,
  formatMatchScore,
  getMatchSets,
} from './matchScore.js';
import { formatDrawForWhatsApp, formatRecapForWhatsApp } from './share.js';
import {
  shuffleBalancedMatches,
  swapPlayersInRound,
} from './shuffler.js';
import {
  bindLoginEvents as bindAuthLoginEvents,
  clearPinLockTimer as clearAuthPinLockTimer,
  handlePinDigit as handleAuthPinDigit,
} from './controllers/auth.js';
import {
  bindCasualMatchEvents,
  openNewCasualMatchModal,
} from './controllers/casualMatches.js';
import {
  bindInterclubEvents,
  loadInterclubMatches,
} from './controllers/interclub.js';
import {
  exportStateBackup,
  resetLocalDemoData,
  store,
  uid,
} from './store.js';
import { ICONS, ICONS_FILLED } from './ui/icons.js';
import { renderModal } from './ui/modals.js';
import { applyRouteToUi, formatRouteHash, parseRouteHash } from './ui/router.js';
import { attachModalSwipeClose } from './ui/swipeClose.js';
import {
  cssAttrEscape,
  escapeHtml,
  getCurrentMatchdayId,
  getCurrentUser,
  getPlayersMap,
  getSelectedMatchday,
  getUserNotifications,
  isAppStandalone,
  isHomeFabVisible,
  toFriendlyError,
  urlBase64ToUint8Array,
} from './ui/utils.js';
import {
  renderCompetitieTab,
  renderFantasyTab,
  renderLoginScreen,
  renderStatsTab,
  renderWoensdagTab,
} from './ui/views.js';

const THEME_STORAGE_KEY = 'tw_theme_mode';
const HEADER_THEME_COLOR = '#0F4C3A';
const ZOOM_LOCK_STORAGE_KEY = 'tw_lock_zoom';
const VIEWPORT_LOCKED = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
const VIEWPORT_FREE = 'width=device-width, initial-scale=1.0, viewport-fit=cover';

function loadSavedZoomLock() {
  try {
    const val = localStorage.getItem(ZOOM_LOCK_STORAGE_KEY);
    return val === 'off' ? false : true;
  } catch {
    return true;
  }
}

function applyZoomLock(locked) {
  const safe = Boolean(locked);
  if (typeof document !== 'undefined') {
    if (safe) document.documentElement.setAttribute('data-lock-zoom', 'true');
    else document.documentElement.removeAttribute('data-lock-zoom');
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp) vp.setAttribute('content', safe ? VIEWPORT_LOCKED : VIEWPORT_FREE);
  }
  try {
    localStorage.setItem(ZOOM_LOCK_STORAGE_KEY, safe ? 'on' : 'off');
  } catch {
    // negeer opslagfouten in private browsing
  }
  return safe;
}

function loadSavedTheme() {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : 'system';
  } catch {
    return 'system';
  }
}

function syncThemeColorMeta() {
  if (typeof document === 'undefined' || !document.head) return;
  const existing = document.querySelectorAll('meta[name="theme-color"]');
  existing.forEach((el) => el.remove());
  const meta = document.createElement('meta');
  meta.setAttribute('name', 'theme-color');
  meta.setAttribute('content', HEADER_THEME_COLOR);
  document.head.appendChild(meta);
}

function applyTheme(mode) {
  const safe = mode === 'light' || mode === 'dark' ? mode : 'system';
  if (typeof document !== 'undefined') {
    if (safe === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', safe);
    syncThemeColorMeta();
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, safe);
  } catch {
    // negeer opslagfouten in private browsing
  }
  return safe;
}

// ============================================================
// App State
// ============================================================
const ui = {
  state: null,
  currentUserId: null,
  activeTab: 'woensdag',
  fantasySubTab: 'ploeg',
  competitieSubTab: 'tennis',
  statsSubTab: 'hof',
  selectedMatchdayId: null,
  busy: false,
  themeMode: applyTheme(loadSavedTheme()),
  zoomLocked: applyZoomLock(loadSavedZoomLock()),

  // Login / PIN flow
  loginGuestsOpen: false,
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
  isStandalone: isAppStandalone(),
  canNativeInstall: false,
  showInstallHelp: false,

  // Handmatig spelers wisselen
  swapRoundNumber: null,
  swapFirstPlayerId: null,
  expandedPresenceMatchdayId: null,
  showAbsentInFantasy: false,
  syncing: false,
  interclubMatches: loadInterclubMatches(),

  // Fantasy draft buffer
  draftPickedIds: [],
  draftCaptainId: null,
  draftMatchdayId: null,

  // Active modal
  modal: null,
  isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
};

function clearPinLockTimer() {
  clearAuthPinLockTimer(ui);
}

function getAuthCtx() {
  return { ui, render, withAction, reloadData, showToast };
}

function syncRouteHash(replace = false) {
  if (typeof window === 'undefined' || !ui.currentUserId) return;
  const targetHash = formatRouteHash(ui);
  if (window.location.hash === targetHash) return;
  try {
    if (replace) window.history.replaceState(window.history.state, '', targetHash);
    else window.history.pushState({ route: targetHash }, '', targetHash);
  } catch {
    window.location.hash = targetHash;
  }
}

function pushModalHistory() {
  if (typeof window === 'undefined' || ui.modalHistoryActive) return;
  try {
    window.history.pushState({ ...(window.history.state || {}), modal: true }, '', window.location.hash || formatRouteHash(ui));
    ui.modalHistoryActive = true;
  } catch {
    // negeer history-fouten in restricted contexts
  }
}

function clearModalHistoryFlag() {
  if (typeof window === 'undefined' || !ui.modalHistoryActive) return;
  ui.modalHistoryActive = false;
  try {
    if (window.history.state?.modal) {
      window.history.replaceState({ route: formatRouteHash(ui) }, '', window.location.hash || formatRouteHash(ui));
    }
  } catch {
    // negeer history-fouten
  }
}

function captureFocusDescriptor() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  if (el.id) return `[id="${cssAttrEscape(el.id)}"]`;
  const attrs = [
    'data-pin-digit',
    'data-toggle-fantasy-player',
    'data-set-captain',
    'data-toggle-attend',
    'data-tab',
    'data-subtab',
    'data-my-rsvp',
    'data-step-score',
    'data-reshuffle-round',
    'data-delete-award',
    'data-reset-pin',
    'data-delete-guest',
    'data-open-player',
    'data-cal-date',
    'data-quick-md-date',
    'data-select-award-key',
    'data-select-award-player',
    'data-edit-casual',
    'data-notif-go-award',
  'data-notif-go-fantasy',
  'data-notif-go-rsvp',
  'data-delete-casual',
  'data-delete-interclub',
    'data-casual-step-score',
  ];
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
  const md = getSelectedMatchday(ui);
  const user = getCurrentUser(ui);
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

async function maybeAutoShuffle(md) {
  if (!md || md.attendingPlayerIds.length !== 8) return false;
  const hasRound1 = await store.hasRoundMatches(ui.state, md.id, 1);
  if (hasRound1) return false;

  const playersMap = getPlayersMap(ui.state);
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

let swRegistration = null;
let lastSwUpdateCheckAt = 0;

function checkForAppUpdate(force = false) {
  const now = Date.now();
  if (!swRegistration) return Promise.resolve();
  if (!force && now - lastSwUpdateCheckAt < 30000) return Promise.resolve();
  lastSwUpdateCheckAt = now;
  return swRegistration.update().catch(() => {});
}

// ============================================================
// Init & Sync
// ============================================================
async function init() {
  if ('serviceWorker' in navigator) {
    let hadController = Boolean(navigator.serviceWorker.controller);
    let reloadingForUpdate = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (reloadingForUpdate) return;
      reloadingForUpdate = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        lastSwUpdateCheckAt = Date.now();
        return reg.pushManager?.getSubscription?.();
      })
      .then((sub) => {
        ui.pushSubscribed = Boolean(sub);
      })
      .catch(() => {});
  }

  const initialRoute = typeof window !== 'undefined' ? parseRouteHash(window.location.hash) : null;
  if (initialRoute) applyRouteToUi(ui, initialRoute);

  window.addEventListener('popstate', () => {
    if (ui.modal) {
      ui.modalHistoryActive = false;
      ui.modal = null;
      render();
      restoreFocusAfterModal();
      return;
    }
    if (!ui.currentUserId) return;
    const route = parseRouteHash(window.location.hash);
    if (route && applyRouteToUi(ui, route)) {
      ui.swapRoundNumber = null;
      ui.swapFirstPlayerId = null;
      render({ scrollTop: true, scrollBehavior: 'instant' });
    }
  });

  window.addEventListener('hashchange', () => {
    if (!ui.currentUserId) return;
    const route = parseRouteHash(window.location.hash);
    if (route && applyRouteToUi(ui, route)) {
      ui.swapRoundNumber = null;
      ui.swapFirstPlayerId = null;
      render({ scrollTop: true, scrollBehavior: 'instant' });
    }
  });

  window.addEventListener('keydown', (e) => {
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
        handleAuthPinDigit(e.key, getAuthCtx());
      } else if (e.key === 'Backspace') {
        ui.pinBuffer = ui.pinBuffer.slice(0, -1);
        ui.pinError = '';
        render();
      }
    }
  });

  window.addEventListener('online', () => {
    ui.isOffline = false;
    checkForAppUpdate(true);
    reloadData(false, true);
  });
  window.addEventListener('offline', () => {
    ui.isOffline = true;
    render();
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    ui.canNativeInstall = true;
    if (ui.modal?.type === 'settings') render();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    ui.canNativeInstall = false;
    ui.isStandalone = true;
    ui.showInstallHelp = false;
    showToast('De Beekers is geïnstalleerd!');
    if (ui.modal?.type === 'settings') render();
  });

  document.addEventListener('visibilitychange', () => {
    const now = Date.now();
    if (document.visibilityState === 'visible') {
      checkForAppUpdate();
    }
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

  store
    .onAuthStateChange((event, playerId) => {
      if (event === 'SIGNED_OUT' || (ui.state?.mode === 'supabase' && ui.currentUserId && !playerId)) {
        ui.currentUserId = null;
        ui.modal = null;
        ui.draftMatchdayId = null;
        ui.selectedMatchdayId = null;
        reloadData(false, true);
      }
    })
    .catch(() => {});
}

async function reloadData(initial = false, silent = false) {
  const showSpinner = !initial && !silent;
  if (showSpinner) {
    ui.syncing = true;
    render();
  }
  try {
    const authPlayerId = await store.getAuthenticatedPlayerId();

    // Na strict RLS mag `anon` geen beschermde tabellen lezen: laad eerst alleen players_public
    if (!authPlayerId) {
      ui.currentUserId = null;
      ui.state = await store.loadPlayersPublic();
      render();
      return;
    }

    ui.state = await store.loadAll();
    if (!getPlayersMap(ui.state).has(authPlayerId)) {
      await store.signOut();
      ui.currentUserId = null;
      ui.state = await store.loadPlayersPublic();
      render();
      return;
    }

    ui.currentUserId = authPlayerId;
    ui.state.matchdays.sort((a, b) => b.date.localeCompare(a.date));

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
      const newest = ui.state.matchdays[0];
      const todayISO = formatLocalISO(new Date());
      if (newest.status === 'completed' || newest.date < todayISO) {
        await ensureNextWednesdayOpen(newest.date);
      }
    }

    if (initial || !ui.selectedMatchdayId) {
      ui.selectedMatchdayId = getCurrentMatchdayId(ui.state);
    }

    syncFantasyDraft();
    render();
    if (!initial && !silent) showToast('Gegevens bijgewerkt.');
  } catch (err) {
    console.error(err);
    if (initial) {
      document.getElementById('app').innerHTML = `
        <div class="loading-screen">
          <h2>Kon gegevens niet laden</h2>
          <p class="loading-error-msg">${escapeHtml(err.message || err)}</p>
        </div>
      `;
    } else {
      showToast('Kon niet vernieuwen. Controleer je internetverbinding.', true);
    }
  } finally {
    if (showSpinner) {
      ui.syncing = false;
      render();
    }
  }
}

// ============================================================
// Render Router (persistent header/nav shell prevents logo flicker)
// ============================================================
const NAV_ITEMS = [
  { key: 'woensdag', label: 'Speeldag', icon: 'calendar' },
  { key: 'fantasy', label: 'Fantasy', icon: 'trophy' },
  { key: 'competitie', label: 'Competitie', icon: 'chart' },
  { key: 'stats', label: 'Stats', icon: 'star' },
];

let lastRenderedModalType = null;
let lastRenderedTab = null;
let lastRenderedSubTabKey = null;
let lastRenderedPresenceExpanded = null;
let lastMainHtml = null;
let lastModalHtml = null;
let lastShellNavTab = null;
let lastShellMode = null;

function bindShellEvents() {
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.dataset.tab;
      if (nextTab === ui.activeTab) {
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
      ui.activeTab = nextTab;
      ui.swapRoundNumber = null;
      ui.swapFirstPlayerId = null;
      syncRouteHash(false);
      render({ scrollTop: true, scrollBehavior: 'instant' });
    });
  });

  document.getElementById('btn-go-home')?.addEventListener('click', () => {
    ui.activeTab = 'woensdag';
    ui.modal = null;
    ui.swapRoundNumber = null;
    ui.swapFirstPlayerId = null;
    syncRouteHash(false);
    render({ scrollTop: true });
  });

  document.getElementById('btn-sync')?.addEventListener('click', () => reloadData(false));

  document.getElementById('btn-open-notifications')?.addEventListener('click', () => {
    ui.lastModalTriggerSelector = captureFocusDescriptor();
    ui.modal = { type: 'notifications', payload: {} };
    render();
  });

  document.getElementById('btn-quick-casual-match')?.addEventListener('click', () => {
    launchCasualModalFromBall();
  });

  document.getElementById('btn-open-settings')?.addEventListener('click', () => {
    ui.modal = { type: 'settings', payload: {} };
    render();
  });
}

let deferredInstallPrompt = null;

// ============================================================
// Tennisbal -> Mac "Genie in a bottle" animatie voor Losse Enkel
// ============================================================
let fabLaunchInProgress = false;
let genieModalClosing = false;
let pendingGenieOpen = false;
let lastFabRect = null;
let casualOpenedFromBall = false;

function prefersReducedMotion() {
  return Boolean(
    typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

function getFallbackFabRect() {
  if (typeof window === 'undefined') return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const size = 60;
  const rightOffset = Math.max(16, (vw - 660) / 2 + 16);
  const left = vw - rightOffset - size;
  const top = vh - 76 - size;
  return { left, top, width: size, height: size, right: left + size, bottom: top + size };
}

function computeGenieOffsets(modalEl, originRect) {
  const modalRect = modalEl.getBoundingClientRect();
  const src = originRect || getFallbackFabRect();
  if (!src || !modalRect.width || !modalRect.height) {
    return { dx: 120, dy: 240 };
  }
  const srcCx = src.left + src.width / 2;
  const srcCy = src.top + src.height / 2;
  const modalCx = modalRect.left + modalRect.width / 2;
  const modalCy = modalRect.top + modalRect.height / 2;
  return {
    dx: Math.round(srcCx - modalCx),
    dy: Math.round(srcCy - modalCy),
  };
}

function spawnGenieBallOrb(srcRect) {
  if (typeof document === 'undefined' || !srcRect) return;
  document.querySelectorAll('.genie-ball-orb').forEach((el) => el.remove());

  const orb = document.createElement('div');
  orb.className = 'genie-ball-orb';
  orb.setAttribute('aria-hidden', 'true');
  orb.style.left = `${srcRect.left}px`;
  orb.style.top = `${srcRect.top}px`;
  orb.style.width = `${srcRect.width}px`;
  orb.style.height = `${srcRect.height}px`;
  orb.innerHTML = `
    <svg class="fab-ball-art" viewBox="0 0 60 60" aria-hidden="true">
      <path class="seam-outline" d="M2 16 C17 21, 17 39, 2 44" />
      <path class="seam-outline" d="M58 16 C43 21, 43 39, 58 44" />
      <path class="seam-fill" d="M2 16 C17 21, 17 39, 2 44" />
      <path class="seam-fill" d="M58 16 C43 21, 43 39, 58 44" />
      <path class="ball-shine" d="M18 11 A18 18 0 0 1 28 7" />
    </svg>
  `;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const targetX = vw / 2 - (srcRect.left + srcRect.width / 2);
  const targetY = Math.min(vh * 0.42, vh / 2) - (srcRect.top + srcRect.height / 2);
  orb.style.setProperty('--orb-tx', `${Math.round(targetX)}px`);
  orb.style.setProperty('--orb-ty', `${Math.round(targetY)}px`);
  document.body.appendChild(orb);

  const cleanup = () => orb.remove();
  orb.addEventListener('animationend', cleanup, { once: true });
  setTimeout(cleanup, 420);
}

function playGenieModalOpenAnimation() {
  const modalEl = document.querySelector('.modal-casual');
  const backdropEl = document.getElementById('modal-backdrop');
  if (!modalEl || !backdropEl) return;

  const { dx, dy } = computeGenieOffsets(modalEl, lastFabRect);
  modalEl.style.setProperty('--genie-dx', `${dx}px`);
  modalEl.style.setProperty('--genie-dy', `${dy}px`);

  modalEl.classList.remove('is-entering', 'is-genie-closing');
  backdropEl.classList.remove('is-entering', 'is-genie-backdrop-out');
  backdropEl.classList.add('is-genie-backdrop-in');
  modalEl.classList.add('is-genie-opening');

  let finished = false;
  const finishOpen = () => {
    if (finished) return;
    finished = true;
    modalEl.classList.remove('is-genie-opening');
    backdropEl.classList.remove('is-genie-backdrop-in');
  };
  modalEl.addEventListener('animationend', finishOpen, { once: true });
  setTimeout(finishOpen, 450);
}

function triggerFabCatchBounce() {
  const fabEl = document.getElementById('btn-quick-casual-match');
  if (!fabEl || fabEl.hidden || fabEl.classList.contains('is-away') || prefersReducedMotion()) return;
  fabEl.classList.remove('is-launching', 'is-catching');
  void fabEl.offsetWidth;
  fabEl.classList.add('is-catching');
  const cleanup = () => fabEl.classList.remove('is-catching');
  fabEl.addEventListener('animationend', cleanup, { once: true });
  setTimeout(cleanup, 360);
}

function launchCasualModalFromBall() {
  if (fabLaunchInProgress || genieModalClosing || ui.modal) return;
  if (!isHomeFabVisible(ui)) return;

  const fabEl = document.getElementById('btn-quick-casual-match');
  if (!fabEl || prefersReducedMotion()) {
    casualOpenedFromBall = false;
    openNewCasualMatchModal({ ui, render, captureFocusDescriptor });
    return;
  }

  const rect = fabEl.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    lastFabRect = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right: rect.right,
      bottom: rect.bottom,
    };
  } else {
    lastFabRect = getFallbackFabRect();
  }

  fabLaunchInProgress = true;
  casualOpenedFromBall = true;
  pendingGenieOpen = true;
  spawnGenieBallOrb(lastFabRect);
  openNewCasualMatchModal({ ui, render, captureFocusDescriptor });
  setTimeout(() => {
    fabLaunchInProgress = false;
  }, 180);
}

function closeModalWithOptionalGenie({ fromSwipe = false } = {}) {
  const shouldGenieClose =
    !fromSwipe &&
    ui.modal?.type === 'casualMatch' &&
    casualOpenedFromBall &&
    isHomeFabVisible(ui) &&
    !prefersReducedMotion();

  if (!shouldGenieClose) {
    if (ui.modal?.type === 'casualMatch') casualOpenedFromBall = false;
    ui.modal = null;
    if (fromSwipe) {
      ui.lastModalTriggerSelector = null;
      render();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      return;
    }
    render();
    restoreFocusAfterModal();
    return;
  }

  if (genieModalClosing) return;
  const modalEl = document.querySelector('.modal-casual');
  const backdropEl = document.getElementById('modal-backdrop');
  if (!modalEl || !backdropEl) {
    casualOpenedFromBall = false;
    ui.modal = null;
    render();
    restoreFocusAfterModal();
    return;
  }

  genieModalClosing = true;
  const { dx, dy } = computeGenieOffsets(modalEl, lastFabRect);
  modalEl.style.setProperty('--genie-dx', `${dx}px`);
  modalEl.style.setProperty('--genie-dy', `${dy}px`);
  modalEl.classList.remove('is-entering', 'is-genie-opening');
  backdropEl.classList.remove('is-entering', 'is-genie-backdrop-in');
  modalEl.classList.add('is-genie-closing');
  backdropEl.classList.add('is-genie-backdrop-out');

  let finalized = false;
  const finalizeClose = () => {
    if (finalized) return;
    finalized = true;
    genieModalClosing = false;
    casualOpenedFromBall = false;
    ui.modal = null;
    render();
    restoreFocusAfterModal();
    triggerFabCatchBounce();
  };
  modalEl.addEventListener('animationend', finalizeClose, { once: true });
  setTimeout(finalizeClose, 300);
}

function updateShellChrome(user) {
  const syncBtn = document.getElementById('btn-sync');
  if (syncBtn) {
    syncBtn.classList.toggle('is-syncing', Boolean(ui.syncing));
    syncBtn.disabled = Boolean(ui.syncing);
  }
  const notifs = user ? getUserNotifications(ui.state, user.id) : { total: 0, casual: [] };
  const pendingCount = notifs.total;
  const badgeEl = document.getElementById('notif-badge');
  if (badgeEl) {
    badgeEl.hidden = pendingCount === 0;
    badgeEl.textContent = pendingCount > 9 ? '9+' : String(pendingCount);
  }
  const bellBtn = document.getElementById('btn-open-notifications');
  if (bellBtn) {
    const label = pendingCount > 0 ? `Meldingen (${pendingCount} openstaand)` : 'Meldingen';
    bellBtn.setAttribute('aria-label', label);
    bellBtn.setAttribute('title', label);
    bellBtn.classList.toggle('has-pending', pendingCount > 0);
  }
  const userNameEl = document.getElementById('header-user-name');
  if (userNameEl && user && userNameEl.textContent !== user.shortName) {
    userNameEl.textContent = user.shortName;
  }
  if (lastShellNavTab !== ui.activeTab) {
    document.querySelectorAll('[data-tab]').forEach((btn) => {
      const key = btn.dataset.tab;
      const item = NAV_ITEMS.find((n) => n.key === key);
      if (!item) return;
      const isActive = key === ui.activeTab;
      btn.classList.toggle('active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
      const iconWrap = btn.querySelector('.nav-icon');
      if (iconWrap) {
        iconWrap.innerHTML = isActive ? ICONS_FILLED[item.icon] : ICONS[item.icon];
      }
    });
    lastShellNavTab = ui.activeTab;
  }
}

function render({ scrollTop = false, scrollBehavior = 'smooth' } = {}) {
  const root = document.getElementById('app');
  if (!ui.state) return;

  const hasModal = Boolean(ui.modal);
  const currentModalType = ui.modal?.type || null;
  const shouldAnimateModal = Boolean(currentModalType && currentModalType !== lastRenderedModalType);
  if (hasModal && !lastRenderedModalType && ui.currentUserId) {
    pushModalHistory();
  } else if (!hasModal && lastRenderedModalType) {
    clearModalHistoryFlag();
  }
  if (!hasModal && !genieModalClosing) {
    casualOpenedFromBall = false;
  }
  lastRenderedModalType = currentModalType;

  const shouldAnimateTab = Boolean(
    ui.currentUserId && lastRenderedTab && lastRenderedTab !== ui.activeTab
  );
  const currentSubTabKey =
    ui.activeTab === 'fantasy'
      ? `fantasy:${ui.fantasySubTab}`
      : ui.activeTab === 'competitie'
        ? `competitie:${ui.competitieSubTab}`
        : ui.activeTab === 'stats'
          ? `stats:${ui.statsSubTab}`
          : null;
  const shouldAnimateSubTab = Boolean(
    ui.currentUserId &&
      !shouldAnimateTab &&
      currentSubTabKey &&
      lastRenderedSubTabKey &&
      currentSubTabKey !== lastRenderedSubTabKey &&
      lastRenderedSubTabKey.split(':')[0] === ui.activeTab
  );
  lastRenderedTab = ui.currentUserId ? ui.activeTab : null;
  lastRenderedSubTabKey = ui.currentUserId ? currentSubTabKey : null;

  const presenceExpandedKey =
    ui.activeTab === 'woensdag' && ui.expandedPresenceMatchdayId
      ? ui.expandedPresenceMatchdayId
      : null;
  const shouldAnimatePresence = Boolean(
    presenceExpandedKey && presenceExpandedKey !== lastRenderedPresenceExpanded
  );
  lastRenderedPresenceExpanded = presenceExpandedKey;

  document.documentElement?.classList.toggle('has-modal', hasModal);
  document.body?.classList.toggle('has-modal', hasModal);
  document.documentElement?.classList.toggle('is-login', !ui.currentUserId);
  document.body?.classList.toggle('is-login', !ui.currentUserId);

  const focusSelector = captureFocusDescriptor();
  const prevWinScroll = typeof window !== 'undefined' ? window.scrollY : 0;
  const prevModalScroll = document.querySelector('.modal')?.scrollTop || 0;

  if (!ui.currentUserId) {
    lastMainHtml = null;
    lastModalHtml = null;
    lastShellNavTab = null;
    lastShellMode = null;
    root.innerHTML = renderLoginScreen(ui);
    bindAuthLoginEvents(getAuthCtx());
    if (focusSelector) document.querySelector(focusSelector)?.focus({ preventScroll: true });
    return;
  }

  syncFantasyDraft();
  const user = getCurrentUser(ui);

  // Mount persistent shell (header, logo, nav) once so switching tabs never flickers the logo
  const needsShellMount = !root.querySelector('.app-shell') || lastShellMode !== ui.state.mode;
  if (needsShellMount) {
    lastShellMode = ui.state.mode;
    lastMainHtml = null;
    lastModalHtml = null;
    lastShellNavTab = null;
    root.innerHTML = `
      <div class="app-shell${ui.activeTab === 'woensdag' ? ' is-home-tab' : ''}${ui.activeTab === 'fantasy' ? ' is-fantasy-tab' : ''}">
        <a href="#main-content" class="skip-link">Spring naar inhoud</a>
        <header class="top-header">
          <div class="top-header-row">
            <button type="button" class="brand" id="btn-go-home" aria-label="Ga naar startscherm">
              <img src="./assets/logo-beekers.png" alt="De Beekers" class="brand-logo" decoding="sync" />
              <div class="brand-text">
                <h1>DE BEEKERS</h1>
                <div class="brand-sub">${escapeHtml(CONFIG.APP_SUBTITLE)}</div>
              </div>
            </button>
            <div class="header-actions">
              ${ui.state.mode === 'supabase' ? `
                <button type="button" class="icon-btn icon-btn-plain ${ui.syncing ? 'is-syncing' : ''}" id="btn-sync" aria-label="Vernieuwen" title="Vernieuwen" ${ui.syncing ? 'disabled' : ''}>${ICONS.refresh}</button>
              ` : ''}
              <button type="button" class="icon-btn icon-btn-plain notif-btn" id="btn-open-notifications" aria-label="Meldingen" title="Meldingen">
                ${ICONS.bell}
                <span class="notif-badge" id="notif-badge" hidden></span>
              </button>
              <button type="button" class="user-pill" id="btn-open-settings" aria-label="Profiel en instellingen">
                <span id="header-user-name">${escapeHtml(user.shortName)}</span>
                ${ICONS.settings}
              </button>
            </div>
          </div>
        </header>

        <main class="main-content" id="main-content"></main>

        <button type="button" class="fab-enkel" id="btn-quick-casual-match" aria-label="Losse enkel toevoegen" title="Losse enkel toevoegen"${ui.activeTab === 'woensdag' ? '' : ' hidden'}>
          <svg class="fab-ball-art" viewBox="0 0 60 60" aria-hidden="true">
            <path class="seam-outline" d="M2 16 C17 21, 17 39, 2 44" />
            <path class="seam-outline" d="M58 16 C43 21, 43 39, 58 44" />
            <path class="seam-fill" d="M2 16 C17 21, 17 39, 2 44" />
            <path class="seam-fill" d="M58 16 C43 21, 43 39, 58 44" />
            <path class="ball-shine" d="M18 11 A18 18 0 0 1 28 7" />
          </svg>
          <span class="fab-enkel-plus" aria-hidden="true">${ICONS.plus}</span>
          <span class="fab-enkel-label">Enkel</span>
        </button>

        <nav class="bottom-nav" aria-label="Hoofdnavigatie">
          <div class="bottom-nav-inner">
            ${NAV_ITEMS.map((item) => `
              <button type="button" class="nav-btn" data-tab="${item.key}">
                <span class="nav-icon" aria-hidden="true">${ICONS[item.icon]}</span>
                <span>${item.label}</span>
              </button>
            `).join('')}
          </div>
        </nav>
      </div>
      <div id="modal-root"></div>
    `;
    bindShellEvents();
  }

  updateShellChrome(user);

  const mainEl = document.getElementById('main-content');
  const modalRoot = document.getElementById('modal-root');

  const nextMainHtml = `
    ${ui.isOffline ? `<div class="offline-bar" role="status">Geen internetverbinding — wijzigingen worden mogelijk niet direct gesynchroniseerd.</div>` : ''}
    ${ui.activeTab === 'woensdag' ? renderWoensdagTab(ui) : ''}
    ${ui.activeTab === 'fantasy' ? renderFantasyTab(ui) : ''}
    ${ui.activeTab === 'competitie' ? renderCompetitieTab(ui) : ''}
    ${ui.activeTab === 'stats' ? renderStatsTab(ui) : ''}
  `;
  const nextModalHtml = ui.modal ? renderModal(ui) : '';

  const mainChanged = nextMainHtml !== lastMainHtml;
  const modalChanged = nextModalHtml !== lastModalHtml;

  if (mainChanged && mainEl) {
    mainEl.innerHTML = nextMainHtml;
    lastMainHtml = nextMainHtml;
  }
  const isHomeTab = ui.activeTab === 'woensdag';
  const showFab = isHomeFabVisible(ui);
  const shellEl = root.querySelector('.app-shell');
  shellEl?.classList.toggle('is-home-tab', isHomeTab);
  shellEl?.classList.toggle('is-fantasy-tab', ui.activeTab === 'fantasy');
  const fabEl = document.getElementById('btn-quick-casual-match');
  if (fabEl) {
    fabEl.hidden = !isHomeTab;
    fabEl.classList.toggle('is-away', isHomeTab && !showFab);
    fabEl.disabled = !showFab;
    fabEl.tabIndex = showFab ? 0 : -1;
    fabEl.setAttribute('aria-hidden', showFab ? 'false' : 'true');
  }
  if (modalChanged && modalRoot) {
    modalRoot.innerHTML = nextModalHtml;
    lastModalHtml = nextModalHtml;
  }

  if (mainChanged || modalChanged) {
    bindAppEvents({ bindMain: mainChanged, bindModal: modalChanged });
  }

  if (shouldAnimateTab && mainEl) {
    mainEl.classList.remove('is-tab-entering');
    void mainEl.offsetWidth;
    mainEl.classList.add('is-tab-entering');
  }
  if (shouldAnimateSubTab) {
    const panelEl = mainEl?.querySelector('.subnav-panel');
    if (panelEl) {
      panelEl.classList.remove('is-entering');
      void panelEl.offsetWidth;
      panelEl.classList.add('is-entering');
    }
  }
  if (shouldAnimatePresence) {
    document.getElementById('presence-details-panel')?.classList.add('is-entering');
  }
  if (shouldAnimateModal) {
    if (pendingGenieOpen && currentModalType === 'casualMatch' && !prefersReducedMotion()) {
      pendingGenieOpen = false;
      playGenieModalOpenAnimation();
    } else {
      pendingGenieOpen = false;
      document.getElementById('modal-backdrop')?.classList.add('is-entering');
      document.querySelector('.modal')?.classList.add('is-entering');
    }
  } else if (!currentModalType) {
    pendingGenieOpen = false;
  }
  if (modalChanged && prevModalScroll && document.querySelector('.modal')) {
    document.querySelector('.modal').scrollTop = prevModalScroll;
  }
  if (typeof window !== 'undefined') {
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: scrollBehavior });
    } else if (mainChanged && prevWinScroll) {
      window.scrollTo({ top: prevWinScroll, behavior: 'instant' });
    }
  }
  if ((mainChanged || modalChanged) && focusSelector && !scrollTop) {
    const el = document.querySelector(focusSelector);
    if (el && el.tagName !== 'SELECT') el.focus({ preventScroll: true });
  }
}

// ============================================================
// App Event Handlers
// ============================================================
const boundEvents = new WeakMap();

function bindAppEvents({ bindMain = true, bindModal = true } = {}) {
  if (!bindMain && !bindModal) return;
  const bindOnce = (el, evt, fn) => {
    if (!el) return;
    let evts = boundEvents.get(el);
    if (!evts) { evts = new Set(); boundEvents.set(el, evts); }
    if (evts.has(evt)) return;
    evts.add(evt);
    el.addEventListener(evt, fn);
  };


  function selectMatchdayById(mdId) {
    if (!mdId) return;
    ui.selectedMatchdayId = mdId;
    ui.draftMatchdayId = null;
    ui.swapRoundNumber = null;
    ui.swapFirstPlayerId = null;
    ui.expandedPresenceMatchdayId = null;
    ui.showAbsentInFantasy = false;
    syncFantasyDraft();
  }

  bindOnce(document.getElementById('btn-toggle-presence-details'), 'click', () => {
    const md = getSelectedMatchday(ui);
    if (!md) return;
    ui.expandedPresenceMatchdayId = ui.expandedPresenceMatchdayId === md.id ? null : md.id;
    render();
  });

  function openMatchdayPicker() {
    const md = getSelectedMatchday(ui);
    const parts = parseISODate(md?.date) || parseISODate(formatLocalISO());
    ui.lastModalTriggerSelector = captureFocusDescriptor();
    ui.modal = {
      type: 'matchdayPicker',
      payload: {
        year: parts.year,
        month: parts.month,
        selectedDate: null,
      },
    };
    render();
  }

  function openNewMatchdayModal(initialDate = null) {
    if (!ui.modal) {
      ui.lastModalTriggerSelector = captureFocusDescriptor();
    }
    const chosen = parseISODate(initialDate) ? initialDate : getNextWednesdayISO();
    ui.modal = {
      type: 'newMatchday',
      payload: {
        initialDate: chosen,
        date: chosen,
      },
    };
    render();
  }

  document.querySelectorAll('[data-step-matchday]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const targetId = btn.dataset.stepMatchday;
      if (!targetId) return;
      selectMatchdayById(targetId);
      render();
    });
  });

  bindOnce(document.getElementById('btn-open-matchday-picker'), 'click', openMatchdayPicker);
  bindOnce(document.getElementById('btn-open-matchday-overview'), 'click', openMatchdayPicker);

  bindOnce(document.getElementById('btn-cal-prev-month'), 'click', () => {
    if (ui.modal?.type !== 'matchdayPicker') return;
    let { year, month } = ui.modal.payload;
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
    ui.modal.payload = { ...ui.modal.payload, year, month };
    render();
  });

  bindOnce(document.getElementById('btn-cal-next-month'), 'click', () => {
    if (ui.modal?.type !== 'matchdayPicker') return;
    let { year, month } = ui.modal.payload;
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
    ui.modal.payload = { ...ui.modal.payload, year, month };
    render();
  });

  bindOnce(document.getElementById('btn-cal-today'), 'click', () => {
    if (ui.modal?.type !== 'matchdayPicker') return;
    const todayParts = parseISODate(formatLocalISO());
    ui.modal.payload = {
      ...ui.modal.payload,
      year: todayParts.year,
      month: todayParts.month,
    };
    render();
  });

  document.querySelectorAll('[data-cal-date]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const mdId = btn.dataset.calMdId;
      const dateISO = btn.dataset.calDate;
      if (mdId) {
        selectMatchdayById(mdId);
        ui.modal = null;
        render();
        restoreFocusAfterModal();
        return;
      }
      if (ui.modal?.type !== 'matchdayPicker' || !dateISO) return;
      const parts = parseISODate(dateISO);
      ui.modal.payload = {
        ...ui.modal.payload,
        year: parts ? parts.year : ui.modal.payload.year,
        month: parts ? parts.month : ui.modal.payload.month,
        selectedDate: dateISO,
      };
      render();
    });
  });

  document.querySelectorAll('[data-cal-select-md]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      selectMatchdayById(btn.dataset.calSelectMd);
      ui.modal = null;
      render();
      restoreFocusAfterModal();
    });
  });

  document.querySelectorAll('[data-cal-jump]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      if (ui.modal?.type !== 'matchdayPicker') return;
      const [yy, mm] = String(btn.dataset.calJump || '').split('-').map(Number);
      if (Number.isInteger(yy) && Number.isInteger(mm)) {
        ui.modal.payload = { ...ui.modal.payload, year: yy, month: mm };
        render();
      }
    });
  });

  bindOnce(document.getElementById('btn-cal-start-date'), 'click', (e) => {
    openNewMatchdayModal(e.currentTarget.dataset.startDate);
  });

  bindOnce(document.getElementById('btn-cal-new-matchday'), 'click', () => {
    const candidate = ui.modal?.type === 'matchdayPicker' ? ui.modal.payload?.selectedDate : null;
    openNewMatchdayModal(candidate);
  });

  // Persoonlijke RSVP (met korte bevestiging als de loting al bestaat en je afzegt)
  document.querySelectorAll('[data-my-rsvp]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const md = getSelectedMatchday(ui);
      const user = getCurrentUser(ui);
      const status = btn.dataset.myRsvp;
      const isCurrentlyYes = Boolean(md?.attendingPlayerIds?.includes(user?.id));
      const runRsvp = () =>
        withAction(async () => {
          const result = await setPlayerRsvp(md, user.id, status);
          if (status === 'yes' && !result.autoShuffled && !result.full) {
            showToast('Je staat op Aanwezig.');
          } else if (status === 'no') {
            showToast('Je staat op Afwezig.');
          }
          render();
        });

      if (status === 'no' && isCurrentlyYes && hasFantasyDraft(md, ui.state.matches)) {
        openConfirmModal({
          title: 'Toch afwezig doorgeven?',
          message: 'De loting is al gemaakt. Weet je zeker dat je jezelf op afwezig wilt zetten?',
          confirmLabel: 'Zet afwezig',
          onConfirm: runRsvp,
        });
        return;
      }
      runRsvp();
    });
  });

  // Toggle speler in de lijst
  document.querySelectorAll('[data-toggle-attend]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const md = getSelectedMatchday(ui);
      if (!md) return;
      const pid = btn.dataset.toggleAttend;
      const user = getCurrentUser(ui);
      const isYes = md.attendingPlayerIds.includes(pid);
      const nextStatus = isYes ? 'no' : 'yes';
      const targetPlayer = getPlayersMap(ui.state).get(pid);
      const targetShort = targetPlayer?.shortName || targetPlayer?.name || 'deze speler';
      const targetFull = targetPlayer?.name || targetShort;
      const isOtherPlayer = Boolean(pid && pid !== user?.id);
      const inGuestModal = ui.modal?.type === 'addGuest' && Boolean(btn.closest('.modal-backdrop'));

      const applyToggle = () =>
        withAction(async () => {
          const result = await setPlayerRsvp(md, pid, nextStatus);
          if (result.autoShuffled && ui.modal?.type === 'addGuest') {
            ui.modal = null;
          } else if (!result.autoShuffled && !result.full && isOtherPlayer && !inGuestModal) {
            showToast(
              nextStatus === 'yes'
                ? `${targetShort} staat op Aanwezig.`
                : `${targetShort} staat op Afwezig.`
            );
          }
          render();
        });

      if (isOtherPlayer && !inGuestModal) {
        openConfirmModal({
          title: nextStatus === 'yes' ? `${targetShort} aanwezig zetten?` : `${targetShort} afwezig zetten?`,
          message:
            nextStatus === 'yes'
              ? `Wil je ${targetFull} op aanwezig zetten voor deze speeldag?`
              : `Wil je ${targetFull} op afwezig zetten voor deze speeldag?`,
          confirmLabel: nextStatus === 'yes' ? 'Zet aanwezig' : 'Zet afwezig',
          confirmTone: nextStatus === 'yes' ? 'btn-green' : 'btn-clay',
          onConfirm: applyToggle,
        });
        return;
      }

      applyToggle();
    });
  });

  // Gast toevoegen / kiezen modal
  bindOnce(document.getElementById('btn-open-guest-modal'), 'click', () => {
    ui.lastModalTriggerSelector = captureFocusDescriptor();
    ui.modal = { type: 'addGuest', payload: {} };
    render();
    const hasExistingGuests =
      Boolean(getSelectedMatchday(ui)) && ui.state.players.some((p) => p.isReplacement);
    if (!hasExistingGuests) {
      document.getElementById('guest-name-input')?.focus();
    }
  });

  bindOnce(document.getElementById('btn-confirm-add-guest'), 'click', () =>
    withAction(async () => {
      const name = document.getElementById('guest-name-input')?.value.trim() || '';
      const rawPts = document.getElementById('guest-pts-input')?.value ?? '';
      if (!name) {
        showToast('Vul eerst de naam van de gast in.', true);
        return;
      }
      const newGuest = await store.addReplacementPlayer(ui.state, name, rawPts);
      const md = getSelectedMatchday(ui);
      ui.modal = null;
      showToast(`${newGuest.name} (${newGuest.points} ptn) toegevoegd.`);
      if (md && md.attendingPlayerIds.length < 8) {
        await setPlayerRsvp(md, newGuest.id, 'yes');
      }
      render();
    })
  );

  // Nieuwe speeldag
  bindOnce(document.getElementById('btn-new-matchday'), 'click', () => {
    openNewMatchdayModal();
  });

  document.querySelectorAll('[data-quick-md-date]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      if (ui.modal?.type !== 'newMatchday') return;
      const d = btn.dataset.quickMdDate;
      if (!parseISODate(d)) return;
      ui.modal.payload = { ...ui.modal.payload, date: d };
      render();
    });
  });

  bindOnce(document.getElementById('new-md-date'), 'change', (e) => {
    if (ui.modal?.type !== 'newMatchday') return;
    const d = e.target.value;
    if (!parseISODate(d)) return;
    ui.modal.payload = { ...ui.modal.payload, date: d };
    render();
  });

  bindOnce(document.getElementById('btn-confirm-new-md'), 'click', () =>
    withAction(async () => {
      const dateVal = document.getElementById('new-md-date').value;
      if (!dateVal) return;
      const duplicate = ui.state.matchdays.find((m) => m.date === dateVal);
      if (duplicate) {
        selectMatchdayById(duplicate.id);
        ui.modal = null;
        showToast('Deze speeldag bestaat al en is nu geselecteerd.');
        render();
        restoreFocusAfterModal();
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
      selectMatchdayById(saved.id);
      ui.modal = null;
      showToast(`${saved.label} aangemaakt.`);
      render();
      restoreFocusAfterModal();
    })
  );

  function switchSubTab(group, nextKey, { focus = false } = {}) {
    if (group === 'fantasy' && ui.fantasySubTab !== nextKey) {
      ui.fantasySubTab = nextKey;
      syncRouteHash(false);
      render();
    } else if (group === 'competitie' && ui.competitieSubTab !== nextKey) {
      ui.competitieSubTab = nextKey;
      syncRouteHash(false);
      render();
    } else if (group === 'stats' && ui.statsSubTab !== nextKey) {
      ui.statsSubTab = nextKey;
      syncRouteHash(false);
      render();
    }
    if (focus) {
      document.getElementById(`subtab-${group}-${nextKey}`)?.focus({ preventScroll: true });
    }
  }

  document.querySelectorAll('[data-subtab]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      switchSubTab(btn.dataset.subtabGroup, btn.dataset.subtab);
    });
    bindOnce(btn, 'keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const group = btn.dataset.subtabGroup;
      const siblings = [...document.querySelectorAll(`[data-subtab-group="${group}"]`)];
      const idx = siblings.indexOf(btn);
      if (idx === -1 || siblings.length < 2) return;
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 1 : -1;
      const nextBtn = siblings[(idx + delta + siblings.length) % siblings.length];
      switchSubTab(group, nextBtn.dataset.subtab, { focus: true });
    });
  });

  // Handmatig / opnieuw loten
  async function runShuffle(roundNumber) {
    await withAction(async () => {
      const md = getSelectedMatchday(ui);
      const count = md?.attendingPlayerIds?.length || 0;
      if (!md || ![4, 6, 8].includes(count)) {
        showToast('Er zijn 4, 6 of 8 aanwezige spelers nodig om te loten.');
        return;
      }
      const playersMap = getPlayersMap(ui.state);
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

  bindOnce(document.getElementById('btn-shuffle-round-1'), 'click', () => runShuffle(1));
  bindOnce(document.getElementById('btn-shuffle-next-round'), 'click', () => {
    const md = getSelectedMatchday(ui);
    const rounds = ui.state.matches
      .filter((m) => m.matchdayId === md.id)
      .map((m) => m.roundNumber);
    const nextRound = rounds.length ? Math.max(...rounds) + 1 : 1;
    runShuffle(nextRound);
  });
  document.querySelectorAll('[data-reshuffle-round]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const roundNum = Number(btn.dataset.reshuffleRound);
      const md = getSelectedMatchday(ui);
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
    bindOnce(btn, 'click', () => {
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
    bindOnce(btn, 'click', () =>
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

        const md = getSelectedMatchday(ui);
        const roundMatches = ui.state.matches.filter(
          (m) => m.matchdayId === md.id && m.roundNumber === roundNum
        );
        const swapped = swapPlayersInRound(
          roundMatches,
          ui.swapFirstPlayerId,
          pid,
          getPlayersMap(ui.state)
        );
        await store.replaceRoundMatches(ui.state, md.id, roundNum, swapped);
        ui.swapFirstPlayerId = null;
        showToast('Spelers omgewisseld.');
        render();
      })
    );
  });

  // WhatsApp Share
  bindOnce(document.getElementById('btn-share-draw'), 'click', () => {
    const md = getSelectedMatchday(ui);
    const dayMatches = ui.state.matches.filter((m) => m.matchdayId === md.id);
    const text = formatDrawForWhatsApp(md, dayMatches, getPlayersMap(ui.state));
    shareText(text, `Loting ${md.label}`);
  });

  bindOnce(document.getElementById('btn-share-recap'), 'click', () => {
    const md = getSelectedMatchday(ui);
    const dayMatches = ui.state.matches.filter((m) => m.matchdayId === md.id);
    const dayAwards = ui.state.awards.filter((a) => a.matchdayId === md.id);
    const board = buildFantasyLeaderboard(
      ui.state.players,
      ui.state.matchdays,
      ui.state.matches,
      ui.state.fantasyPicks,
      ui.state.awards
    );
    const text = formatRecapForWhatsApp(md, dayMatches, dayAwards, board, getPlayersMap(ui.state));
    shareText(text, `Uitslagen ${md.label}`);
  });

  // Score modal
  document.querySelectorAll('[data-edit-score]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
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
  const openAwardModal = () => {
    const md = getSelectedMatchday(ui);
    const eligiblePlayers = md?.attendingPlayerIds?.length
      ? ui.state.players.filter((p) => md.attendingPlayerIds.includes(p.id))
      : ui.state.players;
    ui.modal = {
      type: 'award',
      payload: {
        awardKey: FUNNY_AWARDS[0]?.key || '',
        playerId: eligiblePlayers[0]?.id || '',
        note: '',
      },
    };
    render();
  };
  bindOnce(document.getElementById('btn-open-award-modal'), 'click', openAwardModal);
  document.querySelectorAll('[data-open-award-modal]').forEach((btn) => {
    bindOnce(btn, 'click', openAwardModal);
  });

  document.querySelectorAll('[data-select-award-key]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      if (ui.modal?.type !== 'award') return;
      const note = document.getElementById('award-note-input')?.value ?? ui.modal.payload.note ?? '';
      ui.modal.payload = {
        ...ui.modal.payload,
        awardKey: btn.dataset.selectAwardKey,
        note,
      };
      render();
    });
  });

  document.querySelectorAll('[data-select-award-player]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      if (ui.modal?.type !== 'award') return;
      const note = document.getElementById('award-note-input')?.value ?? ui.modal.payload.note ?? '';
      ui.modal.payload = {
        ...ui.modal.payload,
        playerId: btn.dataset.selectAwardPlayer,
        note,
      };
      render();
    });
  });

  bindOnce(document.getElementById('btn-toggle-absent-fantasy'), 'click', () => {
    ui.showAbsentInFantasy = !ui.showAbsentInFantasy;
    render();
  });
  document.querySelectorAll('[data-delete-award]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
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

  // Notification quick-jump buttons
  document.querySelectorAll('[data-notif-go-award]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      ui.selectedMatchdayId = btn.dataset.notifGoAward;
      ui.activeTab = 'woensdag';
      const md = getSelectedMatchday(ui);
      const eligiblePlayers = md?.attendingPlayerIds?.length
        ? ui.state.players.filter((p) => md.attendingPlayerIds.includes(p.id))
        : ui.state.players;
      ui.modal = {
        type: 'award',
        payload: {
          awardKey: FUNNY_AWARDS[0]?.key || '',
          playerId: eligiblePlayers[0]?.id || '',
          note: '',
        },
      };
      syncRouteHash(false);
      render();
    });
  });
  document.querySelectorAll('[data-notif-go-fantasy]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      ui.selectedMatchdayId = btn.dataset.notifGoFantasy;
      ui.activeTab = 'fantasy';
      ui.fantasySubTab = 'ploeg';
      ui.modal = null;
      syncRouteHash(false);
      render({ scrollTop: true });
    });
  });
  document.querySelectorAll('[data-notif-go-rsvp]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      ui.selectedMatchdayId = btn.dataset.notifGoRsvp;
      ui.activeTab = 'woensdag';
      ui.modal = null;
      syncRouteHash(false);
      render({ scrollTop: true });
    });
  });

  // Fantasy Squad Selection
  document.querySelectorAll('[data-toggle-fantasy-player]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const pid = btn.dataset.toggleFantasyPlayer;
      if (ui.draftPickedIds.includes(pid)) {
        ui.draftPickedIds = ui.draftPickedIds.filter((id) => id !== pid);
        if (ui.draftCaptainId === pid) {
          ui.draftCaptainId = ui.draftPickedIds[0] || null;
        }
      } else {
        const md = getSelectedMatchday(ui);
        const playersMap = getPlayersMap(ui.state);
        const budget = getFantasyBudget(md, playersMap, ui.state.matches);
        const currentCost = ui.draftPickedIds.reduce(
          (sum, id) => sum + (playersMap.get(id)?.points || 0),
          0
        );
        const playerCost = playersMap.get(pid)?.points || 0;
        if (ui.draftPickedIds.length >= CONFIG.FANTASY_MAX_SQUAD_SIZE) {
          showToast(`Je hebt al ${CONFIG.FANTASY_MAX_SQUAD_SIZE} spelers gekozen.`, true);
          return;
        }
        if (currentCost + playerCost > budget) {
          showToast(`Niet genoeg budget (${budget - currentCost} ptn over).`, true);
          return;
        }
        ui.draftPickedIds = [...ui.draftPickedIds, pid];
        if (!ui.draftCaptainId) ui.draftCaptainId = pid;
      }
      render();
    });
  });

  document.querySelectorAll('[data-set-captain]').forEach((btn) => {
    bindOnce(btn, 'click', (e) => {
      e.stopPropagation();
      ui.draftCaptainId = btn.dataset.setCaptain;
      render();
    });
  });

  bindOnce(document.getElementById('btn-save-fantasy'), 'click', () =>
    withAction(async () => {
      const md = getSelectedMatchday(ui);
      if (isFantasyClosed(md, new Date(), ui.state.matches)) {
        showToast('Fantasy is gesloten (20:00 op de speeldag).', true);
        render();
        return;
      }
      if (!hasFantasyDraft(md, ui.state.matches)) {
        showToast('Fantasy opent zodra de loting gemaakt is.', true);
        render();
        return;
      }
      const user = getCurrentUser(ui);
      const playersMap = getPlayersMap(ui.state);
      const budget = getFantasyBudget(md, playersMap, ui.state.matches);
      const check = validateFantasyPick(ui.draftPickedIds, ui.draftCaptainId, playersMap, budget);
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
        pickedPlayerIds: [...new Set(ui.draftPickedIds)],
        captainId: ui.draftCaptainId,
        totalCost: check.totalCost,
      });
      showToast('🎉 Fantasy-ploeg opgeslagen!');
      render();
      const card = document.querySelector('.fantasy-squad-card');
      if (card) {
        card.classList.remove('is-saved-pulse');
        void card.offsetWidth;
        card.classList.add('is-saved-pulse');
      }
    })
  );

  // Spelersprofiel modal openen & onderling doorklikken
  document.querySelectorAll('[data-open-player]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      const pid = btn.dataset.openPlayer;
      if (!pid || !getPlayersMap(ui.state).has(pid)) return;
      if (ui.modal?.type === 'playerProfile') {
        const currentPid = ui.modal.payload.playerId;
        if (currentPid === pid) return;
        const history = [...(ui.modal.payload.history || []), currentPid];
        ui.modal = { type: 'playerProfile', payload: { playerId: pid, history } };
      } else {
        ui.lastModalTriggerSelector = captureFocusDescriptor();
        ui.modal = { type: 'playerProfile', payload: { playerId: pid, history: [] } };
      }
      render();
      document.querySelector('.modal-profile')?.scrollTo?.(0, 0);
      document.getElementById('btn-close-modal')?.focus();
    });
  });

  bindOnce(document.getElementById('btn-profile-back'), 'click', () => {
    if (ui.modal?.type !== 'playerProfile') return;
    const history = [...(ui.modal.payload.history || [])];
    const prevId = history.pop();
    if (!prevId || !getPlayersMap(ui.state).has(prevId)) return;
    ui.modal = { type: 'playerProfile', payload: { playerId: prevId, history } };
    render();
    document.querySelector('.modal-profile')?.scrollTo?.(0, 0);
  });

  // Modal close & actions
  const closeActiveModal = (opts = {}) => {
    closeModalWithOptionalGenie({ fromSwipe: Boolean(opts?.fromSwipe) });
  };
  bindOnce(document.getElementById('btn-close-modal'), 'click', closeActiveModal);
  bindOnce(document.getElementById('btn-close-modal-cancel'), 'click', closeActiveModal);
  bindOnce(document.getElementById('btn-confirm-dialog'), 'click', async () => {
    const fn = ui.modal?.payload?.onConfirm;
    ui.modal = null;
    ui.lastModalTriggerSelector = null;
    render();
    if (fn) await fn();
  });
  bindOnce(document.getElementById('modal-backdrop'), 'click', (e) => {
    if (e.target.id === 'modal-backdrop') {
      closeModalWithOptionalGenie();
    }
  });
  const activeModalEl = document.querySelector('.modal');
  if (activeModalEl && !activeModalEl.classList.contains('modal-notifications')) {
    attachModalSwipeClose(
      activeModalEl,
      document.getElementById('modal-backdrop'),
      closeActiveModal
    );
  }

  document.querySelectorAll('[data-select-set]').forEach((el) => {
    bindOnce(el, 'click', (e) => {
      if (e.target.closest('button')) return;
      ui.modal.payload.activeSetIdx = Number(el.dataset.selectSet);
      render();
    });
  });

  bindOnce(document.getElementById('btn-add-set'), 'click', () => {
    const sets = ui.modal.payload.sets;
    if (sets.length >= 3) return;
    sets.push({ a: 0, b: 0 });
    ui.modal.payload.activeSetIdx = sets.length - 1;
    render();
  });

  document.querySelectorAll('[data-remove-set]').forEach((btn) => {
    bindOnce(btn, 'click', (e) => {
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
    bindOnce(btn, 'click', () => {
      const [a, b] = btn.dataset.presetScore.split('-').map(Number);
      const sets = ui.modal.payload.sets;
      const idx = Math.min(ui.modal.payload.activeSetIdx ?? 0, sets.length - 1);
      sets[idx] = { a, b };
      render();
    });
  });

  document.querySelectorAll('[data-step-score]').forEach((btn) => {
    bindOnce(btn, 'click', (e) => {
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

  bindOnce(document.getElementById('btn-confirm-score'), 'click', () =>
    withAction(async () => {
      const { matchId, sets } = ui.modal.payload;
      const finalSets = sets.filter((s, idx) => idx === 0 || s.a > 0 || s.b > 0);
      const droppedEmpty = finalSets.length < sets.length;
      const evalRes = evaluateMatchScore({ sets: finalSets });
      await store.saveMatchScore(ui.state, matchId, evalRes.gamesA, evalRes.gamesB, finalSets);
      ui.modal = null;

      const scoreText = formatMatchScore({ sets: finalSets }, ', ');
      const emptyNote = droppedEmpty ? ' (lege extra set overgeslagen)' : '';
      const md = getSelectedMatchday(ui);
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

  bindOnce(document.getElementById('btn-confirm-award'), 'click', () =>
    withAction(async () => {
      const md = getSelectedMatchday(ui);
      const user = getCurrentUser(ui);
      if (!md.attendingPlayerIds.includes(user.id)) {
        showToast('Alleen aanwezige spelers mogen een award uitreiken.', true);
        return;
      }
      const alreadyVoted = ui.state.awards.some(
        (a) => a.matchdayId === md.id && a.awardedBy === user.id
      );
      if (alreadyVoted) {
        showToast('Je hebt al 1 award uitgereikt voor deze speeldag.', true);
        return;
      }
      const eligiblePlayers = md.attendingPlayerIds.length > 0
        ? ui.state.players.filter((p) => md.attendingPlayerIds.includes(p.id))
        : ui.state.players;
      const awardKey = ui.modal?.payload?.awardKey || FUNNY_AWARDS[0]?.key || '';
      const playerId = ui.modal?.payload?.playerId || eligiblePlayers[0]?.id || '';
      if (md.attendingPlayerIds.length > 0 && !md.attendingPlayerIds.includes(playerId)) {
        showToast('Deze speler is niet meer aanwezig op deze speeldag.', true);
        return;
      }
      const note = (document.getElementById('award-note-input')?.value ?? ui.modal?.payload?.note ?? '').trim();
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

  // App installeren (Android/Chrome native prompt + iOS Safari uitleg in één knop)
  bindOnce(document.getElementById('btn-install-app'), 'click', async () => {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          ui.showInstallHelp = false;
          showToast('De Beekers wordt geïnstalleerd...');
        }
      } catch {
        ui.showInstallHelp = true;
      } finally {
        deferredInstallPrompt = null;
        ui.canNativeInstall = false;
        render();
      }
      return;
    }
    ui.showInstallHelp = !ui.showInstallHelp;
    render();
  });

  // Push notifications
  bindOnce(document.getElementById('btn-enable-push'), 'click', () =>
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
      await store.savePushSubscription(getCurrentUser(ui).id, sub);
      ui.pushSubscribed = true;
      showToast('Maandagavond melding staat aan!');
      render();
    })
  );

  bindOnce(document.getElementById('btn-disable-push'), 'click', () =>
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

  // Theme toggle (Systeem / Licht / Donker)
  document.querySelectorAll('[data-set-theme]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      ui.themeMode = applyTheme(btn.dataset.setTheme);
      render();
    });
  });

  // Zoom-blokkade toggle (schakelbaar voor testen / toegankelijkheid)
  document.querySelectorAll('[data-set-zoom-lock]').forEach((btn) => {
    bindOnce(btn, 'click', () => {
      ui.zoomLocked = applyZoomLock(btn.dataset.setZoomLock === 'on');
      showToast(ui.zoomLocked ? 'Zoomen op dit toestel uitgeschakeld.' : 'Zoomen weer toegestaan op dit toestel.');
      render();
    });
  });

  // Settings actions
  bindOnce(document.getElementById('btn-logout'), 'click', () =>
    withAction(async () => {
      await store.signOut();
      ui.currentUserId = null;
      ui.modal = null;
      ui.draftMatchdayId = null;
      ui.selectedMatchdayId = null;
      ui.state = await store.loadPlayersPublic();
      render();
    })
  );

  bindOnce(document.getElementById('btn-add-sub'), 'click', () =>
    withAction(async () => {
      const nameEl = document.getElementById('add-sub-name');
      const ptsEl = document.getElementById('add-sub-pts');
      const name = nameEl.value.trim();
      if (!name) {
        showToast('Vul eerst de naam van de gast in.', true);
        return;
      }
      const added = await store.addReplacementPlayer(ui.state, name, ptsEl.value);
      const md = getSelectedMatchday(ui);
      if (md && md.attendingPlayerIds.length < 8) {
        await setPlayerRsvp(md, added.id, 'yes');
      }
      showToast(`${added.name} (${added.points} ptn) toegevoegd.`);
      render();
    })
  );

  document.querySelectorAll('[data-edit-pts]').forEach((input) => {
    bindOnce(input, 'change', () =>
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
    bindOnce(btn, 'click', () => {
      const pid = btn.dataset.resetPin;
      const p = getPlayersMap(ui.state).get(pid);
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
    bindOnce(btn, 'click', () => {
      const pid = btn.dataset.deleteGuest;
      const p = getPlayersMap(ui.state).get(pid);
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

  bindOnce(document.getElementById('btn-refresh-app'), 'click', () =>
    withAction(async () => {
      if (navigator.onLine === false) {
        showToast('Je bent offline — maak eerst verbinding om de nieuwste versie op te halen.', true);
        return;
      }
      showToast('Nieuwste versie ophalen...');
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('de-beekers-') && !k.startsWith('de-beekers-fonts-'))
            .map((k) => caches.delete(k))
        );
      }
      if ('serviceWorker' in navigator) {
        const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
        if (reg) await reg.update().catch(() => {});
      }
      window.location.reload();
    })
  );

  bindOnce(document.getElementById('btn-export-backup'), 'click', () => {
    const json = exportStateBackup(ui.state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `de-beekers-backup-${formatLocalISO(new Date())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backup gedownload.');
  });

  const controllerCtx = {
    ui,
    bindOnce,
    render,
    withAction,
    showToast,
    openConfirmModal,
    captureFocusDescriptor,
    restoreFocusAfterModal,
    syncRouteHash,
  };
  bindCasualMatchEvents(controllerCtx);
  bindInterclubEvents(controllerCtx);

  bindOnce(document.getElementById('btn-reset-demo'), 'click', () => {
    ui.state = { mode: 'local', lastSyncedAt: new Date().toISOString(), ...resetLocalDemoData() };
    ui.selectedMatchdayId = getCurrentMatchdayId(ui.state);
    ui.draftMatchdayId = null;
    ui.modal = null;
    showToast('Demo-data hersteld.');
    render();
  });
}

init();
