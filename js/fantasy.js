// Fantasy Engine v2 (Premier League Fantasy + Vorm & Waarde-Scout)
import { CONFIG } from './config.js';
import { FANTASY_RULES, FUNNY_AWARDS } from './data/defaultData.js';
import { evaluateMatchScore } from './matchScore.js';

const AWARD_BY_KEY = new Map(FUNNY_AWARDS.map((a) => [a.key, a]));

export function isFantasyClosed(matchday, now = new Date(), matches = []) {
  if (!matchday) return true;
  if (matchday.status === 'locked' || matchday.status === 'completed') return true;
  if (matchday.fantasyOverrideOpen) return false;
  // Sluit ook zodra er al een uitslag is ingevuld voor deze speeldag
  if ((matches || []).some((m) => m.matchdayId === matchday.id && m.completed)) return true;
  if (!matchday.date) return false;

  const [y, m, d] = matchday.date.split('-').map(Number);
  if (!y || !m || !d) return false;
  // Standaard deadline: woensdag om 20:00 lokale tijd
  const deadline = new Date(y, m - 1, d, 20, 0, 0, 0);
  return now.getTime() >= deadline.getTime();
}

export function getFantasyDeadlineLabel(matchday, now = new Date(), matches = []) {
  if (!matchday?.date) return '';
  const [y, m, d] = matchday.date.split('-').map(Number);
  const deadline = new Date(y, m - 1, d, 20, 0, 0, 0);
  const closed = isFantasyClosed(matchday, now, matches);
  const dateStr = deadline.toLocaleDateString('nl-BE', {
    day: 'numeric',
    month: 'short',
  });
  const weekdayShort = deadline
    .toLocaleDateString('nl-BE', { weekday: 'short' })
    .replace(/\.$/, '');
  if (closed) {
    const hasCompletedMatch = (matches || []).some(
      (mt) => mt.matchdayId === matchday.id && mt.completed
    );
    if (hasCompletedMatch && now.getTime() < deadline.getTime()) {
      return 'Gesloten (uitslagen ingevuld)';
    }
    if (matchday.status === 'locked' && now.getTime() < deadline.getTime()) {
      return 'Gesloten (vergrendeld)';
    }
    return `Gesloten (${weekdayShort} ${dateStr} om 20:00)`;
  }

  const diffMs = Math.max(0, deadline.getTime() - now.getTime());
  const diffHours = Math.floor(diffMs / 3600000);
  const diffMins = Math.floor((diffMs % 3600000) / 60000);

  const isSameDay =
    now.getFullYear() === deadline.getFullYear() &&
    now.getMonth() === deadline.getMonth() &&
    now.getDate() === deadline.getDate();

  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const isTomorrow =
    tomorrow.getFullYear() === deadline.getFullYear() &&
    tomorrow.getMonth() === deadline.getMonth() &&
    tomorrow.getDate() === deadline.getDate();

  if (isSameDay) {
    return `Sluit vandaag om 20:00 (nog ${diffHours}u ${diffMins}m)`;
  }
  if (isTomorrow) {
    return `Sluit morgen om 20:00 (nog ${diffHours}u ${diffMins}m)`;
  }
  return `Sluit ${weekdayShort} ${dateStr} om 20:00`;
}

export function hasFantasyDraft(matchday, matches = []) {
  if (!matchday) return false;
  return (matches || []).some((m) => m.matchdayId === matchday.id);
}

export function getFantasyBudget(matchday, players = [], matches = []) {
  const baseBudget = CONFIG.FANTASY_BUDGET ?? 65;
  const dayMatches = matchday
    ? (matches || []).filter((m) => m.matchdayId === matchday.id)
    : [];
  const draftIds = dayMatches.flatMap((m) => [
    ...(m.teamAIds || []),
    ...(m.teamBIds || []),
  ]);
  const poolIds = [
    ...new Set(draftIds.length > 0 ? draftIds : matchday?.attendingPlayerIds || []),
  ];
  if (poolIds.length === 0) return baseBudget;

  const playersById =
    players instanceof Map ? players : new Map((players || []).map((p) => [p.id, p]));
  const poolSum = poolIds.reduce(
    (sum, id) => sum + (playersById.get(id)?.points || 0),
    0
  );
  const ratio = CONFIG.FANTASY_BUDGET_RATIO ?? 0.53;
  const maxBudget = CONFIG.FANTASY_MAX_BUDGET ?? 150;
  const scaled = Math.round((poolSum * ratio) / 5) * 5;
  return Math.min(maxBudget, Math.max(baseBudget, scaled));
}

export function validateFantasyPick(
  pickedPlayerIds,
  captainId,
  playersById,
  budget = CONFIG.FANTASY_BUDGET
) {
  const uniqueIds = [...new Set(pickedPlayerIds || [])];
  const minSize = CONFIG.FANTASY_MIN_SQUAD_SIZE ?? 2;
  const maxSize = CONFIG.FANTASY_MAX_SQUAD_SIZE ?? CONFIG.FANTASY_SQUAD_SIZE ?? 4;

  if (uniqueIds.length < minSize || uniqueIds.length > maxSize) {
    return {
      valid: false,
      error: `Kies tussen ${minSize} en ${maxSize} spelers voor je ploeg.`,
      totalCost: 0,
    };
  }
  if (!captainId || !uniqueIds.includes(captainId)) {
    return {
      valid: false,
      error: 'Kies 1 speler uit je ploeg als Kapitein (2x punten).',
      totalCost: 0,
    };
  }

  let totalCost = 0;
  for (const id of uniqueIds) {
    const p = playersById.get(id);
    if (!p) {
      return { valid: false, error: 'Onbekende speler geselecteerd.', totalCost: 0 };
    }
    totalCost += p.points || 0;
  }

  if (totalCost > budget) {
    return {
      valid: false,
      error: `Budget overschreden (${totalCost}/${budget} ptn).`,
      totalCost,
    };
  }

  return { valid: true, error: null, totalCost };
}

export function calculateMatchdayPlayerScores(matchdayId, matches, awards) {
  const scores = new Map();

  function ensureEntry(playerId) {
    if (!scores.has(playerId)) {
      scores.set(playerId, { total: 0, wins: 0, losses: 0, breakdown: [] });
    }
    return scores.get(playerId);
  }

  function addEntry(playerId, label, points) {
    const entry = ensureEntry(playerId);
    entry.total += points;
    entry.breakdown.push({ label, points });
  }

  const dayMatches = (matches || []).filter((m) => m.matchdayId === matchdayId && m.completed);
  const playedSet = new Set();

  for (const m of dayMatches) {
    const res = evaluateMatchScore(m);
    const teamA = m.teamAIds || [];
    const teamB = m.teamBIds || [];
    const ratingA = Number(m.teamARating ?? 0);
    const ratingB = Number(m.teamBRating ?? 0);

    for (const pid of [...teamA, ...teamB]) {
      if (!playedSet.has(pid)) {
        playedSet.add(pid);
        addEntry(pid, 'Gespeeld', FANTASY_RULES.PLAYED);
      }
    }

    for (const pid of teamA) {
      if (res.aWon) {
        ensureEntry(pid).wins += 1;
        addEntry(pid, `Winst (Court ${m.courtNumber})`, FANTASY_RULES.WIN);
        if (ratingB - ratingA >= FANTASY_RULES.GIANT_KILLER_THRESHOLD) {
          addEntry(pid, 'Reuzendoder ⚔️', FANTASY_RULES.GIANT_KILLER_BONUS);
        }
      } else if (res.bWon) {
        ensureEntry(pid).losses += 1;
      } else if (res.isDraw) {
        addEntry(pid, `Gelijkspel (Court ${m.courtNumber})`, FANTASY_RULES.DRAW);
      }
      if (res.setsWonA > 0) {
        addEntry(
          pid,
          `${res.setsWonA} ${res.setsWonA === 1 ? 'set' : 'sets'} gewonnen`,
          res.setsWonA * FANTASY_RULES.PER_SET_WON
        );
      }
      if (res.bagelsA > 0) {
        addEntry(
          pid,
          res.bagelsA > 1 ? `${res.bagelsA}x Bagel uitgedeeld 🥯` : 'Bagel uitgedeeld 🥯',
          res.bagelsA * FANTASY_RULES.BAGEL_BONUS
        );
      }
      if (res.gamesA > 0) {
        addEntry(pid, `${res.gamesA} games gewonnen`, res.gamesA * FANTASY_RULES.PER_GAME_WON);
      }
    }

    for (const pid of teamB) {
      if (res.bWon) {
        ensureEntry(pid).wins += 1;
        addEntry(pid, `Winst (Court ${m.courtNumber})`, FANTASY_RULES.WIN);
        if (ratingA - ratingB >= FANTASY_RULES.GIANT_KILLER_THRESHOLD) {
          addEntry(pid, 'Reuzendoder ⚔️', FANTASY_RULES.GIANT_KILLER_BONUS);
        }
      } else if (res.aWon) {
        ensureEntry(pid).losses += 1;
      } else if (res.isDraw) {
        addEntry(pid, `Gelijkspel (Court ${m.courtNumber})`, FANTASY_RULES.DRAW);
      }
      if (res.setsWonB > 0) {
        addEntry(
          pid,
          `${res.setsWonB} ${res.setsWonB === 1 ? 'set' : 'sets'} gewonnen`,
          res.setsWonB * FANTASY_RULES.PER_SET_WON
        );
      }
      if (res.bagelsB > 0) {
        addEntry(
          pid,
          res.bagelsB > 1 ? `${res.bagelsB}x Bagel uitgedeeld 🥯` : 'Bagel uitgedeeld 🥯',
          res.bagelsB * FANTASY_RULES.BAGEL_BONUS
        );
      }
      if (res.gamesB > 0) {
        addEntry(pid, `${res.gamesB} games gewonnen`, res.gamesB * FANTASY_RULES.PER_GAME_WON);
      }
    }
  }

  const dayAwards = (awards || []).filter((a) => a.matchdayId === matchdayId);
  for (const aw of dayAwards) {
    const def = AWARD_BY_KEY.get(aw.awardKey);
    if (def) {
      addEntry(aw.playerId, `${def.emoji} ${def.title}`, def.fantasyPoints);
    }
  }

  return scores;
}

export function calculateManagerMatchdayScore(pick, playerScoresMap, matchday = null) {
  if (!pick) {
    return {
      total: 0,
      playerDetails: [],
      confidenceBoosterPoints: 0,
      attendanceBonusPoints: 0,
    };
  }

  const uniquePickedIds = [...new Set(pick.pickedPlayerIds || [])];
  let total = 0;
  const playerDetails = uniquePickedIds.map((pid) => {
    const base = playerScoresMap.get(pid)?.total || 0;
    const isCaptain = pid === pick.captainId;
    const finalPoints = isCaptain ? base * CONFIG.CAPTAIN_MULTIPLIER : base;
    total += finalPoints;
    return {
      playerId: pid,
      basePoints: base,
      isCaptain,
      finalPoints,
    };
  });

  // Confidence Booster: 2,5x (+50% afgerond) i.p.v. 2x als je jezelf als kapitein kiest én wint (wins > losses)
  const selfScore = pick.managerId ? playerScoresMap.get(pick.managerId) : null;
  const selfWon = Boolean(selfScore && (selfScore.wins || 0) > (selfScore.losses || 0));
  const hasConfidenceBooster = Boolean(
    pick.managerId &&
      pick.captainId === pick.managerId &&
      uniquePickedIds.includes(pick.managerId) &&
      selfWon &&
      (selfScore?.total || 0) > 0
  );
  const extraMultiplier = Math.max(
    0,
    (FANTASY_RULES.CONFIDENCE_BOOSTER_MULTIPLIER ?? CONFIG.CAPTAIN_MULTIPLIER) -
      CONFIG.CAPTAIN_MULTIPLIER
  );
  const confidenceBoosterPoints = hasConfidenceBooster
    ? Math.round(selfScore.total * extraMultiplier)
    : 0;
  total += confidenceBoosterPoints;

  // Aanwezigheidsbonus: vaste kleine boost voor managers die zelf aanwezig zijn op de speeldag
  const isManagerPresent = Boolean(
    pick.managerId && matchday?.attendingPlayerIds?.includes(pick.managerId)
  );
  const attendanceBonusPoints = isManagerPresent
    ? FANTASY_RULES.ATTENDANCE_BONUS ?? 0
    : 0;
  total += attendanceBonusPoints;

  return { total, playerDetails, confidenceBoosterPoints, attendanceBonusPoints };
}

export function buildFantasyLeaderboard(players, matchdays, matches, fantasyPicks, awards) {
  const managerTotals = new Map();

  for (const p of players) {
    managerTotals.set(p.id, {
      player: p,
      totalPoints: 0,
      weeksPlayed: 0,
      bestWeek: 0,
      lastWeekPoints: 0,
      history: [],
    });
  }

  const sortedMatchdays = [...(matchdays || [])].sort((a, b) => a.date.localeCompare(b.date));
  let latestScoredMatchdayId = null;

  for (const md of sortedMatchdays) {
    const dayMatches = matches.filter((m) => m.matchdayId === md.id && m.completed);
    if (dayMatches.length === 0) continue;

    latestScoredMatchdayId = md.id;
    const playerScores = calculateMatchdayPlayerScores(md.id, matches, awards);
    const dayPicks = fantasyPicks.filter((fp) => fp.matchdayId === md.id);

    for (const pick of dayPicks) {
      const row = managerTotals.get(pick.managerId);
      if (!row) continue;
      const res = calculateManagerMatchdayScore(pick, playerScores, md);
      row.totalPoints += res.total;
      row.bestWeek = row.weeksPlayed === 0 ? res.total : Math.max(row.bestWeek, res.total);
      row.weeksPlayed += 1;
      row.history.push({ matchdayId: md.id, label: md.label, points: res.total });
    }
  }

  if (latestScoredMatchdayId) {
    for (const row of managerTotals.values()) {
      const last = row.history.find((h) => h.matchdayId === latestScoredMatchdayId);
      row.lastWeekPoints = last ? last.points : 0;
    }
  }

  return [...managerTotals.values()]
    .filter((r) => !r.player.isReplacement || r.weeksPlayed > 0)
    .sort(
      (a, b) =>
        b.totalPoints - a.totalPoints ||
        b.bestWeek - a.bestWeek ||
        a.player.name.localeCompare(b.player.name)
    );
}

/**
 * Vorm & Waarde-Scout:
 * Berekent per speler de recente vorm (gem. fantasy punten over laatste 3 speeldagen)
 * met lichte demping bij kleine steekproef (empirical-Bayes prior) en een
 * Waarde-index (punten per 10 ptn aankoopprijs), en selecteert de Gouden Tip.
 */
export function computeFantasyScout(players, matchdays, matches, awards, attendingPlayerIds = []) {
  const recentCompletedMds = [...(matchdays || [])]
    .filter((md) => matches.some((m) => m.matchdayId === md.id && m.completed))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  const totals = new Map();
  const counts = new Map();
  let leagueSum = 0;
  let leagueEntries = 0;

  for (const md of recentCompletedMds) {
    const scores = calculateMatchdayPlayerScores(md.id, matches, awards);
    for (const [pid, entry] of scores.entries()) {
      totals.set(pid, (totals.get(pid) || 0) + entry.total);
      counts.set(pid, (counts.get(pid) || 0) + 1);
      leagueSum += entry.total;
      leagueEntries += 1;
    }
  }

  const leagueAvg = leagueEntries > 0 ? leagueSum / leagueEntries : 0;
  const priorWeight = 0.5;
  const metricsById = new Map();
  let goldenTip = null;

  for (const p of players) {
    const played = counts.get(p.id) || 0;
    const rawTotal = totals.get(p.id) || 0;
    const avgForm = played > 0 ? Math.round((rawTotal / played) * 10) / 10 : 0;
    const smoothedForm =
      played > 0
        ? (rawTotal + priorWeight * leagueAvg) / (played + priorWeight)
        : 0;
    const valueIndex =
      played > 0 && p.points > 0 ? Math.round(((smoothedForm / p.points) * 10) * 10) / 10 : 0;

    const info = { player: p, avgForm, valueIndex, sampleWeeks: played };
    metricsById.set(p.id, info);

    const isAttending = attendingPlayerIds.length === 0 || attendingPlayerIds.includes(p.id);
    if (isAttending && played > 0) {
      if (!goldenTip || info.valueIndex > goldenTip.valueIndex) {
        goldenTip = info;
      }
    }
  }

  return { metricsById, goldenTip };
}
