// Pure UI escaping, formatting & state-lookup helpers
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
