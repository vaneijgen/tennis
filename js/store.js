// Unified Data Store v3:
// - Supabase modus: authenticeert via Edge Function `pin-login` (bcrypt server-side
//   + echte Supabase Auth JWT sessie met app_metadata.player_id / is_admin).
//   Leest spelers uit players_public zodat pin_hash nooit naar de browser lekt.
// - Lokale Demo-modus (?demo=1 of lege config): PBKDF2 (100.000 iteraties + per-speler salt).
import { CONFIG, isSupabaseConfigured } from './config.js';
import { createSeedState } from './data/defaultData.js';

const LOCAL_STORAGE_KEY = 'tennis_woensdag_state_v2';
const SESSION_KEY = 'tennis_woensdag_session_v2';

let supabaseClient = null;

/**
 * Veilige PBKDF2 hash voor lokale/demo pincode-opslag (100k iteraties, per-speler salt).
 */
export async function hashPinLocal(playerId, pin) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(String(pin)),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(`gravel-woensdag-v2::${playerId}`),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return [...new Uint8Array(bits)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

async function getSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (supabaseClient) return supabaseClient;

  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm');
  supabaseClient = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  return supabaseClient;
}

async function invokePinLogin(sb, playerId, pin, mode) {
  const { data, error } = await sb.functions.invoke('pin-login', {
    body: { playerId, pin: String(pin), mode },
  });

  if (error) {
    let status = error.context?.status ?? null;
    let message = error.message || 'Inloggen mislukt.';
    let hasFunctionError = false;
    if (error.context && typeof error.context.json === 'function') {
      try {
        const body = await error.context.clone().json();
        if (body?.error) {
          message = body.error;
          hasFunctionError = true;
        }
      } catch {
        // negeer ongeldige JSON-foutbody
      }
    }
    if (!hasFunctionError && (status === 404 || /NOT_FOUND|Function not found/i.test(message))) {
      throw new Error('Inlogservice (pin-login) is nog niet gedeployed in Supabase.');
    }
    if (mode === 'verify' && status === 401) {
      return { ok: false, error: message };
    }
    throw new Error(message);
  }

  if (!data?.session?.access_token || !data?.session?.refresh_token) {
    throw new Error('Geen geldige sessie ontvangen van pin-login.');
  }

  const { error: sessErr } = await sb.auth.setSession(data.session);
  if (sessErr) throw sessErr;

  return { ok: true, playerId: data.playerId || playerId };
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Zorg dat hasPin altijd gesynchroniseerd is
      parsed.players = (parsed.players || []).map((p) => ({
        ...p,
        hasPin: Boolean(p.hasPin || p.pinHash),
      }));
      parsed.matchdays = (parsed.matchdays || []).map((md) => ({
        ...md,
        rsvp: md.rsvp || Object.fromEntries((md.attendingPlayerIds || []).map((id) => [id, 'yes'])),
      }));
      parsed.casualMatches = Array.isArray(parsed.casualMatches) ? parsed.casualMatches : [];
      return parsed;
    }
  } catch (e) {
    console.warn('Kon lokale opslag niet lezen, laad standaarddata:', e);
  }
  const seed = createSeedState();
  seed.players = seed.players.map((p) => ({ ...p, hasPin: false }));
  saveLocalState(seed);
  return seed;
}

function saveLocalState(state) {
  try {
    const { mode, lastSyncedAt, ...persistable } = state;
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(persistable));
  } catch (e) {
    console.warn('Kon niet opslaan in localStorage:', e);
  }
}

export function getSavedSessionPlayerId() {
  try {
    return localStorage.getItem(SESSION_KEY) || null;
  } catch {
    return null;
  }
}

export function setSavedSessionPlayerId(playerId) {
  try {
    if (playerId) localStorage.setItem(SESSION_KEY, playerId);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // negeer in private browsing zonder opslag
  }
}

export function resetLocalDemoData() {
  const seed = createSeedState();
  seed.players = seed.players.map((p) => ({ ...p, hasPin: false }));
  saveLocalState(seed);
  return seed;
}

export function exportStateBackup(state) {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: CONFIG.APP_NAME,
      players: state.players.map(({ pinHash, ...safe }) => safe),
      matchdays: state.matchdays,
      matches: state.matches,
      casualMatches: state.casualMatches || [],
      fantasyPicks: state.fantasyPicks,
      awards: state.awards,
    },
    null,
    2
  );
}

// ============================================================
// Mappers
// ============================================================
const mapPlayerFromDb = (r) => ({
  id: r.id,
  name: r.name,
  shortName: r.short_name,
  points: r.points,
  tennisstatsId: /^\d+$/.test(String(r.tennisstats_id || '')) ? String(r.tennisstats_id) : null,
  isReplacement: r.is_replacement,
  isAdmin: r.is_admin,
  hasPin: Boolean(r.has_pin ?? r.pin_hash),
  pinHash: null,
  avatarColor: /^#[0-9a-fA-F]{3,8}$/.test(String(r.avatar_color || '').trim())
    ? String(r.avatar_color).trim()
    : '#0F4C3A',
});

const mapMatchdayFromDb = (r) => ({
  id: r.id,
  date: r.date,
  label: r.label,
  status: r.status,
  fantasyOverrideOpen: Boolean(r.fantasy_override_open),
  attendingPlayerIds: r.attending_player_ids || [],
  rsvp: r.rsvp || Object.fromEntries((r.attending_player_ids || []).map((id) => [id, 'yes'])),
});

const mapMatchFromDb = (r) => ({
  id: r.id,
  matchdayId: r.matchday_id,
  roundNumber: r.round_number,
  courtNumber: r.court_number,
  teamAIds: r.team_a_ids || [],
  teamBIds: r.team_b_ids || [],
  teamARating: r.team_a_rating,
  teamBRating: r.team_b_rating,
  scoreA: r.score_a,
  scoreB: r.score_b,
  sets: Array.isArray(r.sets) ? r.sets : null,
  completed: r.completed,
});

const mapCasualMatchFromDb = (r) => ({
  id: r.id,
  playedAt: r.played_at,
  playerAId: r.player_a_id,
  playerBId: r.player_b_id,
  scoreA: r.score_a,
  scoreB: r.score_b,
  sets: Array.isArray(r.sets) ? r.sets : null,
  confirmationStatus: r.confirmation_status === 'pending' ? 'pending' : 'confirmed',
  confirmedBy: r.confirmed_by || null,
  confirmedAt: r.confirmed_at || null,
  createdBy: r.created_by || null,
  createdAt: r.created_at || null,
});

const mapPickFromDb = (r) => ({
  id: r.id,
  matchdayId: r.matchday_id,
  managerId: r.manager_id,
  pickedPlayerIds: r.picked_player_ids || [],
  captainId: r.captain_id,
  totalCost: r.total_cost,
});

const mapAwardFromDb = (r) => ({
  id: r.id,
  matchdayId: r.matchday_id,
  awardKey: r.award_key,
  playerId: r.player_id,
  awardedBy: r.awarded_by || null,
  note: r.note || '',
});

// ============================================================
// Public Store API
// ============================================================
export const store = {
  async getAuthenticatedPlayerId() {
    const sb = await getSupabase();
    if (!sb) return getSavedSessionPlayerId();
    const { data, error } = await sb.auth.getSession();
    if (error || !data?.session?.user) {
      setSavedSessionPlayerId(null);
      return null;
    }
    return data.session.user.app_metadata?.player_id || null;
  },

  async onAuthStateChange(handler) {
    const sb = await getSupabase();
    if (!sb) return null;
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      const playerId = session?.user?.app_metadata?.player_id || null;
      handler(event, playerId);
    });
    return data?.subscription || null;
  },

  async signOut() {
    const sb = await getSupabase();
    setSavedSessionPlayerId(null);
    if (sb) {
      await sb.auth.signOut().catch(() => {});
    }
  },

  async loadPlayersPublic() {
    const sb = await getSupabase();
    if (!sb) {
      return { mode: 'local', lastSyncedAt: new Date().toISOString(), ...loadLocalState() };
    }
    const pRes = await sb.from('players_public').select('*').order('points', { ascending: false });
    if (pRes.error) throw pRes.error;
    return {
      mode: 'supabase',
      lastSyncedAt: null,
      players: (pRes.data || []).map(mapPlayerFromDb),
      matchdays: [],
      matches: [],
      casualMatches: [],
      fantasyPicks: [],
      awards: [],
    };
  },

  async loadAll() {
    const sb = await getSupabase();
    if (!sb) {
      return { mode: 'local', lastSyncedAt: new Date().toISOString(), ...loadLocalState() };
    }

    const [pRes, mdRes, mRes, fpRes, awRes, cmRes] = await Promise.all([
      sb.from('players_public').select('*').order('points', { ascending: false }),
      sb.from('matchdays').select('*').order('date', { ascending: false }),
      sb.from('matches').select('*').order('round_number', { ascending: true }).order('court_number', { ascending: true }),
      sb.from('fantasy_picks').select('*'),
      sb.from('matchday_awards').select('*'),
      sb.from('casual_matches').select('*').order('played_at', { ascending: false }).order('created_at', { ascending: false }),
    ]);

    for (const res of [pRes, mdRes, mRes, fpRes, awRes]) {
      if (res.error) throw res.error;
    }

    // Graceful fallback als casual_matches tabel nog niet in Supabase is aangemaakt
    const casualMatchesMissing =
      cmRes.error && /casual_matches|does not exist|schema cache|42P01|PGRST205/i.test(`${cmRes.error.code || ''} ${cmRes.error.message || ''}`);
    if (cmRes.error && !casualMatchesMissing) {
      throw cmRes.error;
    }

    const matchdays = (mdRes.data || []).map(mapMatchdayFromDb);
    const mdDateById = new Map(matchdays.map((md) => [md.id, md.date || '']));
    const matches = (mRes.data || [])
      .map(mapMatchFromDb)
      .sort((a, b) => {
        const da = mdDateById.get(a.matchdayId) || a.matchdayId || '';
        const db = mdDateById.get(b.matchdayId) || b.matchdayId || '';
        return da.localeCompare(db) || (a.roundNumber - b.roundNumber) || (a.courtNumber - b.courtNumber);
      });

    return {
      mode: 'supabase',
      lastSyncedAt: new Date().toISOString(),
      players: (pRes.data || []).map(mapPlayerFromDb),
      matchdays,
      matches,
      casualMatches: casualMatchesMissing ? [] : (cmRes.data || []).map(mapCasualMatchFromDb),
      fantasyPicks: (fpRes.data || []).map(mapPickFromDb),
      awards: (awRes.data || []).map(mapAwardFromDb),
    };
  },

  async setPlayerPin(state, playerId, pin) {
    if (!/^\d{4}$/.test(String(pin))) {
      throw new Error('Pincode moet exact 4 cijfers zijn.');
    }
    const sb = await getSupabase();
    if (sb) {
      await invokePinLogin(sb, playerId, pin, 'set');
      const p = state.players.find((x) => x.id === playerId);
      if (p) p.hasPin = true;
      return true;
    }

    const hash = await hashPinLocal(playerId, pin);
    const p = state.players.find((x) => x.id === playerId);
    if (p) {
      p.pinHash = hash;
      p.hasPin = true;
    }
    saveLocalState(state);
    return true;
  },

  async verifyPlayerPin(state, playerId, pin) {
    const sb = await getSupabase();
    if (sb) {
      const res = await invokePinLogin(sb, playerId, pin, 'verify');
      return Boolean(res.ok);
    }

    const p = state.players.find((x) => x.id === playerId);
    if (!p || !p.pinHash) return false;
    const enteredHash = await hashPinLocal(playerId, pin);
    return enteredHash === p.pinHash;
  },

  async resetPlayerPin(state, playerId) {
    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb.rpc('reset_player_pin', { p_player_id: playerId });
      if (error) throw error;
    }
    const p = state.players.find((x) => x.id === playerId);
    if (p) {
      p.pinHash = null;
      p.hasPin = false;
    }
    if (!sb) saveLocalState(state);
  },

  async updatePlayerPoints(state, playerId, points) {
    const safePts = Math.max(1, Math.min(100, Math.round(Number(points) || 5)));
    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb.from('players').update({ points: safePts }).eq('id', playerId);
      if (error) throw error;
    }
    const p = state.players.find((x) => x.id === playerId);
    if (p) p.points = safePts;
    if (!sb) saveLocalState(state);
  },

  async addReplacementPlayer(state, name, points) {
    const cleanName = String(name || '').trim().slice(0, 40);
    if (!cleanName) throw new Error('Vul een naam in.');
    const hasPoints = points !== '' && points !== null && points !== undefined && !Number.isNaN(Number(points));
    const parsedPts = hasPoints ? Number(points) : CONFIG.DEFAULT_GUEST_POINTS;
    const safePts = Math.max(1, Math.min(100, Math.round(parsedPts || CONFIG.DEFAULT_GUEST_POINTS)));
    const shortName = cleanName.split(' ')[0];
    const id = `${shortName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'gast'}-${Math.random().toString(36).slice(2, 5)}`;
    const colors = ['#8E3B59', '#3B6E8E', '#7A5C2E', '#4F5D75', '#6A4C93'];
    const newPlayer = {
      id,
      name: cleanName,
      shortName,
      points: safePts,
      isReplacement: true,
      isAdmin: false,
      hasPin: false,
      pinHash: null,
      avatarColor: colors[state.players.length % colors.length],
    };

    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb.from('players').insert({
        id: newPlayer.id,
        name: newPlayer.name,
        short_name: newPlayer.shortName,
        points: newPlayer.points,
        is_replacement: true,
        is_admin: false,
        avatar_color: newPlayer.avatarColor,
      });
      if (error) throw error;
    }
    state.players.push(newPlayer);
    if (!sb) saveLocalState(state);
    return newPlayer;
  },

  async deleteGuestPlayer(state, playerId) {
    const target = state.players.find((p) => p.id === playerId);
    if (!target || !target.isReplacement) {
      throw new Error('Alleen gasten kunnen worden verwijderd.');
    }
    const usedInMatch =
      (state.matches || []).some(
        (m) => (m.teamAIds || []).includes(playerId) || (m.teamBIds || []).includes(playerId)
      ) ||
      (state.casualMatches || []).some(
        (cm) => cm.playerAId === playerId || cm.playerBId === playerId
      );
    if (usedInMatch) {
      throw new Error('Deze gast heeft al wedstrijden gespeeld en kan niet verwijderd worden.');
    }
    const sb = await getSupabase();
    if (sb) {
      let { error } = await sb.rpc('delete_guest_player', { p_player_id: playerId });
      // Graceful fallback als RPC nog niet gedeployed is
      if (error && /delete_guest_player|function.*does not exist/i.test(error.message || '')) {
        const retry = await sb.from('players').delete().eq('id', playerId);
        error = retry.error;
      }
      if (error) throw error;
    }
    state.players = state.players.filter((p) => p.id !== playerId);
    for (const md of state.matchdays || []) {
      md.attendingPlayerIds = (md.attendingPlayerIds || []).filter((id) => id !== playerId);
      if (md.rsvp) delete md.rsvp[playerId];
    }
    if (!sb) saveLocalState(state);
  },

  async saveMatchday(state, matchday) {
    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb.from('matchdays').upsert({
        id: matchday.id,
        date: matchday.date,
        label: matchday.label,
        status: matchday.status,
        attending_player_ids: matchday.attendingPlayerIds,
        rsvp: matchday.rsvp || {},
      });
      if (error) {
        // Als een andere speler net exact dezelfde datum aanmaakte, haal die op i.p.v. crashen
        if (error.code === '23505' || /idx_matchdays_date_unique|duplicate key/i.test(error.message || '')) {
          const { data: existing } = await sb
            .from('matchdays')
            .select('*')
            .eq('date', matchday.date)
            .maybeSingle();
          if (existing) {
            const fresh = mapMatchdayFromDb(existing);
            const exIdx = state.matchdays.findIndex((m) => m.id === fresh.id);
            if (exIdx >= 0) state.matchdays[exIdx] = fresh;
            else state.matchdays.unshift(fresh);
            return fresh;
          }
        }
        throw error;
      }
    }
    const idx = state.matchdays.findIndex((m) => m.id === matchday.id);
    if (idx >= 0) state.matchdays[idx] = matchday;
    else state.matchdays.unshift(matchday);
    if (!sb) saveLocalState(state);
    return matchday;
  },

  /**
   * Haalt de meest recente versie van één speeldag op uit Supabase
   * om overschrijven bij gelijktijdige RSVP's te voorkomen.
   */
  async refreshMatchday(state, matchdayId) {
    const sb = await getSupabase();
    if (!sb) return state.matchdays.find((m) => m.id === matchdayId) || null;
    const { data, error } = await sb
      .from('matchdays')
      .select('*')
      .eq('id', matchdayId)
      .maybeSingle();
    if (error || !data) return state.matchdays.find((m) => m.id === matchdayId) || null;
    const fresh = mapMatchdayFromDb(data);
    const idx = state.matchdays.findIndex((m) => m.id === matchdayId);
    if (idx >= 0) state.matchdays[idx] = fresh;
    else state.matchdays.unshift(fresh);
    return fresh;
  },

  async hasRoundMatches(state, matchdayId, roundNumber) {
    const sb = await getSupabase();
    if (!sb) {
      return state.matches.some(
        (m) => m.matchdayId === matchdayId && m.roundNumber === roundNumber
      );
    }
    const { data, error } = await sb
      .from('matches')
      .select('id')
      .eq('matchday_id', matchdayId)
      .eq('round_number', roundNumber)
      .limit(1);
    if (error) throw error;
    return (data || []).length > 0;
  },

  async replaceRoundMatches(state, matchdayId, roundNumber, newMatches) {
    const sb = await getSupabase();
    if (sb) {
      const rows = newMatches.map((m) => {
        const row = {
          id: m.id,
          matchday_id: m.matchdayId,
          round_number: m.roundNumber,
          court_number: m.courtNumber,
          team_a_ids: m.teamAIds,
          team_b_ids: m.teamBIds,
          team_a_rating: m.teamARating,
          team_b_rating: m.teamBRating,
          score_a: m.scoreA,
          score_b: m.scoreB,
          completed: m.completed,
        };
        if (Array.isArray(m.sets) && m.sets.length > 0) {
          row.sets = m.sets;
        }
        return row;
      });

      const { error: rpcErr } = await sb.rpc('replace_round_matches', {
        p_matchday_id: matchdayId,
        p_round_number: roundNumber,
        p_matches: rows,
      });

      // Graceful fallback als de transactionele RPC nog niet gedeployed is
      if (rpcErr) {
        if (!/replace_round_matches|function.*does not exist/i.test(rpcErr.message || '')) {
          throw rpcErr;
        }
        const { error: delErr } = await sb
          .from('matches')
          .delete()
          .eq('matchday_id', matchdayId)
          .eq('round_number', roundNumber);
        if (delErr) throw delErr;
        const { error: insErr } = await sb.from('matches').insert(rows);
        if (insErr) throw insErr;
      }
    }

    state.matches = state.matches.filter(
      (m) => !(m.matchdayId === matchdayId && m.roundNumber === roundNumber)
    );
    state.matches.push(...newMatches);
    if (!sb) saveLocalState(state);
  },

  async saveMatchScore(state, matchId, scoreA, scoreB, sets = null) {
    const cleanSets =
      Array.isArray(sets) && sets.length > 0
        ? sets.slice(0, 3).map((s) => ({
            a: Math.max(0, Math.min(20, Math.round(Number(s?.a) || 0))),
            b: Math.max(0, Math.min(20, Math.round(Number(s?.b) || 0))),
          }))
        : null;
    const rawA = cleanSets ? cleanSets.reduce((sum, s) => sum + s.a, 0) : scoreA;
    const rawB = cleanSets ? cleanSets.reduce((sum, s) => sum + s.b, 0) : scoreB;
    const safeA = Math.max(0, Math.min(60, Math.round(Number(rawA) || 0)));
    const safeB = Math.max(0, Math.min(60, Math.round(Number(rawB) || 0)));
    const sb = await getSupabase();
    if (sb) {
      const payload = { score_a: safeA, score_b: safeB, completed: true };
      if (cleanSets) payload.sets = cleanSets;
      let { error } = await sb.from('matches').update(payload).eq('id', matchId);
      // Graceful fallback als de sets-kolom nog niet aan Supabase is toegevoegd
      if (error && cleanSets && /sets/i.test(error.message || '')) {
        const retry = await sb
          .from('matches')
          .update({ score_a: Math.min(30, safeA), score_b: Math.min(30, safeB), completed: true })
          .eq('id', matchId);
        error = retry.error;
      }
      if (error) throw error;
    }
    const m = state.matches.find((x) => x.id === matchId);
    if (m) {
      m.scoreA = safeA;
      m.scoreB = safeB;
      m.sets = cleanSets;
      m.completed = true;
    }
    if (!sb) saveLocalState(state);
  },

  async saveFantasyPick(state, pick) {
    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb.from('fantasy_picks').upsert(
        {
          id: pick.id,
          matchday_id: pick.matchdayId,
          manager_id: pick.managerId,
          picked_player_ids: pick.pickedPlayerIds,
          captain_id: pick.captainId,
          total_cost: pick.totalCost,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'matchday_id,manager_id' }
      );
      if (error) throw error;
    }
    const idx = state.fantasyPicks.findIndex(
      (x) => x.matchdayId === pick.matchdayId && x.managerId === pick.managerId
    );
    if (idx >= 0) state.fantasyPicks[idx] = pick;
    else state.fantasyPicks.push(pick);
    if (!sb) saveLocalState(state);
  },

  async addAward(state, award) {
    const safeNote = String(award.note || '').trim().slice(0, 140);
    const cleanAward = { ...award, awardedBy: award.awardedBy || null, note: safeNote };
    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb.from('matchday_awards').insert({
        id: cleanAward.id,
        matchday_id: cleanAward.matchdayId,
        award_key: cleanAward.awardKey,
        player_id: cleanAward.playerId,
        awarded_by: cleanAward.awardedBy,
        note: cleanAward.note,
      });
      if (error) throw error;
    }
    state.awards.push(cleanAward);
    if (!sb) saveLocalState(state);
  },

  async savePushSubscription(playerId, subscription) {
    const json = subscription?.toJSON ? subscription.toJSON() : subscription;
    const endpoint = String(json?.endpoint || '');
    if (!endpoint.startsWith('https://')) {
      throw new Error('Ongeldige push-endpoint (HTTPS vereist).');
    }
    const sb = await getSupabase();
    if (!sb) return false;
    const { error } = await sb.rpc('save_push_subscription', {
      p_endpoint: endpoint,
      p_p256dh: json.keys?.p256dh || '',
      p_auth: json.keys?.auth || '',
    });
    if (error) throw error;
    return true;
  },

  async deletePushSubscription(endpoint) {
    if (!endpoint) return false;
    const sb = await getSupabase();
    if (!sb) return false;
    const { error } = await sb.rpc('delete_push_subscription', { p_endpoint: endpoint });
    if (error) throw error;
    return true;
  },

  async deleteAward(state, awardId) {
    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb.from('matchday_awards').delete().eq('id', awardId);
      if (error) throw error;
    }
    state.awards = state.awards.filter((a) => a.id !== awardId);
    if (!sb) saveLocalState(state);
  },

  async saveCasualMatch(state, match) {
    if (!match?.playerAId || !match?.playerBId) {
      throw new Error('Kies twee spelers.');
    }
    if (match.playerAId === match.playerBId) {
      throw new Error('Kies twee verschillende spelers.');
    }
    const cleanSets = (Array.isArray(match.sets) ? match.sets : [])
      .slice(0, 3)
      .filter((s, idx) => idx === 0 || (s?.a != null && s.a !== '') || (s?.b != null && s.b !== ''))
      .map((s) => ({
        a: Math.max(0, Math.min(20, Math.round(Number(s?.a) || 0))),
        b: Math.max(0, Math.min(20, Math.round(Number(s?.b) || 0))),
      }))
      .filter((s, idx) => idx === 0 || s.a > 0 || s.b > 0);
    if (cleanSets.length === 0) {
      throw new Error('Vul minstens 1 setscore in.');
    }
    const safeA = Math.max(0, Math.min(60, cleanSets.reduce((sum, s) => sum + s.a, 0)));
    const safeB = Math.max(0, Math.min(60, cleanSets.reduce((sum, s) => sum + s.b, 0)));
    const playersList = Array.isArray(state?.players) ? state.players : [];
    const pA = playersList.find((p) => p.id === match.playerAId);
    const pB = playersList.find((p) => p.id === match.playerBId);
    const needsConfirm = Boolean(pA && pB && !pA.isReplacement && !pB.isReplacement);
    const confirmationStatus =
      match.confirmationStatus === 'pending' || match.confirmationStatus === 'confirmed'
        ? match.confirmationStatus
        : needsConfirm
          ? 'pending'
          : 'confirmed';
    const isConfirmed = confirmationStatus === 'confirmed';
    const saved = {
      id: match.id || uid('cm'),
      playedAt: match.playedAt,
      playerAId: match.playerAId,
      playerBId: match.playerBId,
      scoreA: safeA,
      scoreB: safeB,
      sets: cleanSets,
      confirmationStatus,
      confirmedBy: isConfirmed ? (match.confirmedBy || null) : null,
      confirmedAt: isConfirmed ? (match.confirmedAt || new Date().toISOString()) : null,
      createdBy: match.createdBy || null,
    };

    const sb = await getSupabase();
    if (sb) {
      const fullPayload = {
        id: saved.id,
        played_at: saved.playedAt,
        player_a_id: saved.playerAId,
        player_b_id: saved.playerBId,
        score_a: saved.scoreA,
        score_b: saved.scoreB,
        sets: saved.sets,
        confirmation_status: saved.confirmationStatus,
        confirmed_by: saved.confirmedBy,
        confirmed_at: saved.confirmedAt,
        created_by: saved.createdBy,
      };
      let { error } = await sb.from('casual_matches').upsert(fullPayload);
      if (error && /confirmation_status|confirmed_by|confirmed_at/i.test(`${error.code || ''} ${error.message || ''}`)) {
        console.warn('Bevestigingskolommen ontbreken nog in Supabase; voer supabase/casual-matches.sql opnieuw uit.');
        const fallbackPayload = {
          id: saved.id,
          played_at: saved.playedAt,
          player_a_id: saved.playerAId,
          player_b_id: saved.playerBId,
          score_a: saved.scoreA,
          score_b: saved.scoreB,
          sets: saved.sets,
          created_by: saved.createdBy,
        };
        ({ error } = await sb.from('casual_matches').upsert(fallbackPayload));
      }
      if (error) {
        if (/casual_matches|does not exist|schema cache|42P01|PGRST205/i.test(`${error.code || ''} ${error.message || ''}`)) {
          throw new Error('De tabel casual_matches bestaat nog niet in Supabase. Voer eerst supabase/casual-matches.sql uit.');
        }
        throw error;
      }
    }

    if (!Array.isArray(state.casualMatches)) state.casualMatches = [];
    const idx = state.casualMatches.findIndex((x) => x.id === saved.id);
    if (idx >= 0) state.casualMatches[idx] = { ...state.casualMatches[idx], ...saved };
    else state.casualMatches.unshift(saved);
    state.casualMatches.sort((a, b) => String(b.playedAt || '').localeCompare(String(a.playedAt || '')));
    if (!sb) saveLocalState(state);
    return saved;
  },

  async confirmCasualMatch(state, matchId, confirmerId) {
    const existing = (state?.casualMatches || []).find((m) => m.id === matchId);
    if (!existing) throw new Error('Losse enkel niet gevonden.');
    if (!confirmerId || (existing.playerAId !== confirmerId && existing.playerBId !== confirmerId)) {
      throw new Error('Alleen de tegenstander mag deze score bevestigen.');
    }
    if (existing.createdBy && existing.createdBy === confirmerId) {
      throw new Error('Je kunt je eigen ingegeven score niet zelf bevestigen.');
    }
    const confirmedAt = new Date().toISOString();
    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb
        .from('casual_matches')
        .update({
          confirmation_status: 'confirmed',
          confirmed_by: confirmerId,
          confirmed_at: confirmedAt,
        })
        .eq('id', matchId);
      if (error) {
        if (/confirmation_status|confirmed_by|confirmed_at/i.test(`${error.code || ''} ${error.message || ''}`)) {
          throw new Error('Voer eerst de update van supabase/casual-matches.sql uit in Supabase om scores te bevestigen.');
        }
        throw error;
      }
    }
    existing.confirmationStatus = 'confirmed';
    existing.confirmedBy = confirmerId;
    existing.confirmedAt = confirmedAt;
    if (!sb) saveLocalState(state);
    return existing;
  },

  async deleteCasualMatch(state, matchId) {
    const sb = await getSupabase();
    if (sb) {
      const { error } = await sb.from('casual_matches').delete().eq('id', matchId);
      if (error) {
        if (/casual_matches|does not exist|schema cache|42P01|PGRST205/i.test(`${error.code || ''} ${error.message || ''}`)) {
          throw new Error('De tabel casual_matches bestaat nog niet in Supabase. Voer eerst supabase/casual-matches.sql uit.');
        }
        throw error;
      }
    }
    state.casualMatches = (state.casualMatches || []).filter((m) => m.id !== matchId);
    if (!sb) saveLocalState(state);
  },
};
