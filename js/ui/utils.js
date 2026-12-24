// Pure UI escaping, formatting & state-lookup helpers
import { formatLocalISO, formatMatchdayLabel } from '../data/defaultData.js';
import { hasFantasyDraft, isFantasyClosed } from '../fantasy.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function initials(name) {
  return escapeHtml(
    (name || '?')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('')
  );
}

export function safeHexColor(color, fallback = '#0F4C3A') {
  return /^#[0-9a-fA-F]{3,8}$/.test(String(color || '').trim()) ? String(color).trim() : fallback;
}

export function safeTennisStatsId(id) {
  const s = String(id || '').trim();
  return /^\d+$/.test(s) ? s : '';
}

export function cssAttrEscape(val) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(String(val));
  }
  return String(val).replace(/["\\]/g, '\\$&');
}

export function toFriendlyError(err) {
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

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function getPlayersMap(state) {
  return new Map((state?.players || []).map((p) => [p.id, p]));
}

export function isAppStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator?.standalone === true
  );
}

export function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
  );
}

export function isDoublesMatch(m) {
  return (m?.teamAIds?.length || 0) === 2 && (m?.teamBIds?.length || 0) === 2;
}

export function isSinglesMatch(m) {
  return (m?.teamAIds?.length || 0) === 1 && (m?.teamBIds?.length || 0) === 1;
}

export function isRegularPlayer(player) {
  return Boolean(player && !player.isReplacement);
}

export function requiresCasualConfirmation(playersMap, playerAId, playerBId) {
  return isRegularPlayer(playersMap?.get(playerAId)) && isRegularPlayer(playersMap?.get(playerBId));
}

export function isCasualConfirmed(cm) {
  return cm?.confirmationStatus !== 'pending';
}

export function canUserConfirmCasualMatch(cm, viewerId) {
  if (!cm || !viewerId || cm.confirmationStatus !== 'pending') return false;
  const isParticipant = cm.playerAId === viewerId || cm.playerBId === viewerId;
  if (!isParticipant) return false;
  return cm.createdBy !== viewerId;
}

/**
 * Verzamelt alle openstaande meldingen voor de ingelogde gebruiker:
 * - losse enkels ter bevestiging
 * - award van de avond kiezen (als alle scores ingevuld zijn & gebruiker aanwezig is)
 * - Fantasy-ploeg invullen (als loting gemaakt is & deadline nog open)
 * - RSVP doorgeven (als er nog geen loting is op een open speeldag)
 */
export function getUserNotifications(state, userId, now = new Date()) {
  const casual = (state?.casualMatches || []).filter((cm) =>
    canUserConfirmCasualMatch(cm, userId)
  );
  const awards = [];
  const fantasy = [];
  const rsvp = [];

  if (!userId || !state) {
    return { casual, awards, fantasy, rsvp, total: casual.length };
  }

  const playersMap = getPlayersMap(state);
  const user = playersMap.get(userId);
  const matches = state.matches || [];
  const allAwards = state.awards || [];
  const picks = state.fantasyPicks || [];
  const todayISO = formatLocalISO(now);

  for (const md of state.matchdays || []) {
    if (!md?.id) continue;
    const dayMatches = matches.filter((m) => m.matchdayId === md.id);
    const attending = md.attendingPlayerIds || [];
    const isPresent = attending.includes(userId);
    const hasDraft = hasFantasyDraft(md, matches);

    // 1. Award van de avond (alle scores ingevuld, aanwezig, nog niet gestemd)
    if (
      dayMatches.length > 0 &&
      dayMatches.every((m) => m.completed) &&
      isPresent &&
      !allAwards.some((a) => a.matchdayId === md.id && a.awardedBy === userId)
    ) {
      awards.push(md);
    }

    // 2. Open Fantasy-ploeg (loting gemaakt, Fantasy nog open, nog geen ploeg opgeslagen)
    if (
      hasDraft &&
      !isFantasyClosed(md, now, matches) &&
      !picks.some((fp) => fp.matchdayId === md.id && fp.managerId === userId)
    ) {
      fantasy.push(md);
    }

    // 3. Open RSVP (open speeldag zonder loting, vandaag of toekomst, vaste speler, nog geen reactie)
    if (
      md.status === 'open' &&
      !hasDraft &&
      (!md.date || md.date >= todayISO) &&
      isRegularPlayer(user) &&
      !attending.includes(userId) &&
      md.rsvp?.[userId] !== 'yes' &&
      md.rsvp?.[userId] !== 'no'
    ) {
      rsvp.push(md);
    }
  }

  return {
    casual,
    awards,
    fantasy,
    rsvp,
    total: casual.length + awards.length + fantasy.length + rsvp.length,
  };
}

export function casualToMatchShape(cm, playersMap = null) {
  const pA = playersMap?.get(cm.playerAId);
  const pB = playersMap?.get(cm.playerBId);
  const confirmed = isCasualConfirmed(cm);
  return {
    id: cm.id,
    matchdayId: null,
    date: cm.playedAt || '',
    label: cm.playedAt ? formatMatchdayLabel(cm.playedAt) : 'Losse enkel',
    roundNumber: 0,
    courtNumber: 0,
    teamAIds: [cm.playerAId],
    teamBIds: [cm.playerBId],
    teamARating: pA?.points ?? 0,
    teamBRating: pB?.points ?? 0,
    scoreA: cm.scoreA,
    scoreB: cm.scoreB,
    sets: Array.isArray(cm.sets) ? cm.sets : null,
    completed: confirmed,
    isCasual: true,
    confirmationStatus: confirmed ? 'confirmed' : 'pending',
    confirmedBy: cm.confirmedBy || null,
    confirmedAt: cm.confirmedAt || null,
    createdBy: cm.createdBy || null,
  };
}

export function getAllStatsMatches(state) {
  const playersMap = getPlayersMap(state);
  const matchdayMatches = state?.matches || [];
  const casual = (state?.casualMatches || [])
    .filter((cm) => isCasualConfirmed(cm))
    .map((cm) => casualToMatchShape(cm, playersMap));
  return casual.length > 0 ? [...matchdayMatches, ...casual] : matchdayMatches;
}

export function getCurrentUser(ui) {
  return getPlayersMap(ui?.state).get(ui?.currentUserId) || null;
}

export function getSelectedMatchday(ui) {
  if (!ui?.state?.matchdays?.length) return null;
  return (
    ui.state.matchdays.find((m) => m.id === ui.selectedMatchdayId) ||
    ui.state.matchdays[0]
  );
}

export function getCurrentMatchdayId(state, todayISO = formatLocalISO()) {
  const matchdays = state?.matchdays || [];
  if (!matchdays.length) return null;
  const openMds = matchdays
    .filter((m) => m.status === 'open')
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const upcomingOpen = openMds.filter((m) => String(m.date || '') >= todayISO);
  return upcomingOpen[0]?.id || openMds[0]?.id || matchdays[0]?.id || null;
}

export function isHomeFabVisible(ui, todayISO = formatLocalISO()) {
  if (!ui || ui.activeTab !== 'woensdag') return false;
  const selected = getSelectedMatchday(ui);
  if (!selected) return false;
  const currentId = getCurrentMatchdayId(ui.state, todayISO);
  return Boolean(currentId && selected.id === currentId);
}

export function getMatchdaySummary(md, matches = []) {
  if (!md) {
    return {
      kind: 'open',
      label: 'Open',
      attendingCount: 0,
      roundsCount: 0,
      completedMatches: 0,
      totalMatches: 0,
      meta: 'Geen speeldag',
    };
  }
  const dayMatches = (matches || []).filter((m) => m.matchdayId === md.id);
  const roundsCount = new Set(dayMatches.map((m) => m.roundNumber)).size;
  const completedMatches = dayMatches.filter((m) => m.completed).length;
  const attendingCount = md.attendingPlayerIds?.length || 0;

  let kind = 'open';
  let label = 'Open';
  if (md.status === 'completed' || completedMatches > 0) {
    kind = 'completed';
    label = 'Gespeeld';
  } else if (dayMatches.length > 0) {
    kind = 'scheduled';
    label = 'Geloot';
  }

  let meta;
  if (roundsCount > 0) {
    const rondeTxt = roundsCount === 1 ? '1 ronde' : `${roundsCount} rondes`;
    meta = attendingCount > 0 ? `${attendingCount}/8 · ${rondeTxt}` : rondeTxt;
  } else if (attendingCount > 0) {
    meta = `${attendingCount}/8 bevestigd`;
  } else {
    meta = 'Nog geen aanmeldingen';
  }

  return {
    kind,
    label,
    attendingCount,
    roundsCount,
    completedMatches,
    totalMatches: dayMatches.length,
    meta,
  };
}
