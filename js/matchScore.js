// Multi-set score evaluatie voor Woensdag Tennis (1 tot 3 sets, incl. onafgewerkte sets)

/**
 * Bepaalt of een individuele set is afgewerkt:
 * - Minstens 6 games én >= 2 verschil (6-0 t.e.m. 6-4, 7-5, 10-8, ...)
 * - Of 7-6 (tiebreak)
 */
export function isCompletedSet(a, b) {
  const sa = Number(a ?? 0);
  const sb = Number(b ?? 0);
  const hi = Math.max(sa, sb);
  const lo = Math.min(sa, sb);
  if (hi < 6) return false;
  return hi - lo >= 2 || (hi === 7 && lo === 6);
}

/**
 * Normaliseert de sets van een wedstrijd.
 * Ondersteunt zowel nieuwe multi-set wedstrijden (match.sets)
 * als oudere 1-set wedstrijden (enkel match.scoreA / match.scoreB).
 */
export function getMatchSets(match) {
  if (Array.isArray(match?.sets) && match.sets.length > 0) {
    return match.sets.map((s) => ({
      a: Math.max(0, Math.round(Number(s?.a ?? 0))),
      b: Math.max(0, Math.round(Number(s?.b ?? 0))),
    }));
  }
  return [
    {
      a: Math.max(0, Math.round(Number(match?.scoreA ?? 0))),
      b: Math.max(0, Math.round(Number(match?.scoreB ?? 0))),
    },
  ];
}

/**
 * Evalueert een volledige wedstrijd (1 tot 3 sets):
 * - Telt gamesA / gamesB over ALLE gespeelde sets.
 * - Telt setsWonA / setsWonB over enkel AFGEWERKTE sets.
 * - Telt bagelsA / bagelsB (6-0 of hoger met 0 tegen) per afgewerkte set.
 * - Winnaar:
 *   1. Heeft iemand >= 2 afgewerkte sets gewonnen (en meer dan de tegenstander)? Die wint.
 *   2. Anders, als er een onafgewerkte set in de match zit (bv. 6-4, 2-4):
 *      totaal aantal games beslist (8-8 = gelijkspel, 9-6 = A wint).
 *   3. Anders (alle sets afgewerkt, bv. 1 set 6-4 of 2 sets 6-3, 4-6):
 *      meeste gewonnen sets beslist; bij gelijke sets (1-1) beslist het gamesaldo.
 */
export function evaluateMatchScore(match) {
  const sets = getMatchSets(match);

  let gamesA = 0;
  let gamesB = 0;
  let setsWonA = 0;
  let setsWonB = 0;
  let bagelsA = 0;
  let bagelsB = 0;
  let hasUnfinishedSet = false;

  for (const s of sets) {
    gamesA += s.a;
    gamesB += s.b;

    if (isCompletedSet(s.a, s.b)) {
      if (s.a > s.b) {
        setsWonA += 1;
        if (s.b === 0 && s.a >= 6) bagelsA += 1;
      } else if (s.b > s.a) {
        setsWonB += 1;
        if (s.a === 0 && s.b >= 6) bagelsB += 1;
      }
    } else {
      hasUnfinishedSet = true;
    }
  }

  let winner = 'draw'; // 'A' | 'B' | 'draw'
  if (setsWonA >= 2 && setsWonA > setsWonB) {
    winner = 'A';
  } else if (setsWonB >= 2 && setsWonB > setsWonA) {
    winner = 'B';
  } else if (hasUnfinishedSet) {
    if (gamesA > gamesB) winner = 'A';
    else if (gamesB > gamesA) winner = 'B';
    else winner = 'draw';
  } else if (setsWonA !== setsWonB) {
    winner = setsWonA > setsWonB ? 'A' : 'B';
  } else {
    if (gamesA > gamesB) winner = 'A';
    else if (gamesB > gamesA) winner = 'B';
    else winner = 'draw';
  }

  return {
    sets,
    gamesA,
    gamesB,
    setsWonA,
    setsWonB,
    bagelsA,
    bagelsB,
    hasUnfinishedSet,
    winner,
    aWon: winner === 'A',
    bWon: winner === 'B',
    isDraw: winner === 'draw',
  };
}

/**
 * Formatteert sets leesbaar, bv. "6–4 · 3–2" (of "6–4" bij 1 set).
 */
export function formatMatchScore(match, sep = ' · ') {
  const sets = getMatchSets(match);
  return sets.map((s) => `${s.a}–${s.b}`).join(sep);
}
