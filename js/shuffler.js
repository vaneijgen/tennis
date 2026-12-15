// Slimme gebalanceerde dubbel-loter v3 voor 8 spelers (2 courts, 4 duo's)
// - Voorkomt extreme mismatches (nooit 5+3 tegen 40+30)
// - Mixt maximaal van week tot week: recente partners én tegenstanders krijgen
//   zware (aflopende) herhalingsstraf zodat je niet elke week dezelfde teams krijgt.
// - Ondersteunt handmatig wisselen van 2 spelers met live herberekening.

function pairKey(id1, id2) {
  return id1 < id2 ? `${id1}|${id2}` : `${id2}|${id1}`;
}

function generateAllPairings(items) {
  const results = [];
  function helper(remaining, currentPairs) {
    if (remaining.length === 0) {
      results.push(currentPairs);
      return;
    }
    const [first, ...rest] = remaining;
    for (let i = 0; i < rest.length; i++) {
      const partner = rest[i];
      const nextRemaining = rest.filter((_, idx) => idx !== i);
      helper(nextRemaining, [...currentPairs, [first, partner]]);
    }
  }
  helper(items, []);
  return results;
}

/**
 * Berekent een eerlijke maar maximaal afwisselende loting voor exact 8 spelers.
 */
export function shuffleBalancedMatches(players, recentMatches = [], rng = Math.random) {
  if (!players || players.length !== 8) {
    throw new Error('Er zijn exact 8 spelers nodig om 2 wedstrijden van 4 duo’s te loten.');
  }

  // Recency-weighted straffen over de laatste 24 wedstrijden (~6-12 weken)
  // Hoe recenter een duo of tegenstander was, hoe zwaarder de straf tegen herhaling.
  const recentDuoPenalty = new Map();
  const recentOppPenalty = new Map();

  const history = (recentMatches || []).slice(-24);
  const totalHist = history.length;

  history.forEach((m, idx) => {
    const distanceFromEnd = totalHist - 1 - idx; // 0,1 = allerlaatste ronde (2 courts)
    const weeksAgo = Math.floor(distanceFromEnd / 2);
    const partnerWeight = weeksAgo === 0 ? 520 : weeksAgo === 1 ? 260 : weeksAgo === 2 ? 140 : 65;
    const oppWeight = weeksAgo === 0 ? 150 : weeksAgo === 1 ? 75 : weeksAgo === 2 ? 40 : 20;

    const a = m.teamAIds || [];
    const b = m.teamBIds || [];
    if (a.length === 2) {
      const k = pairKey(a[0], a[1]);
      recentDuoPenalty.set(k, (recentDuoPenalty.get(k) || 0) + partnerWeight);
    }
    if (b.length === 2) {
      const k = pairKey(b[0], b[1]);
      recentDuoPenalty.set(k, (recentDuoPenalty.get(k) || 0) + partnerWeight);
    }
    for (const pa of a) {
      for (const pb of b) {
        const ok = pairKey(pa, pb);
        recentOppPenalty.set(ok, (recentOppPenalty.get(ok) || 0) + oppWeight);
      }
    }
  });

  const all4DuoPartitions = generateAllPairings(players);
  const candidates = [];

  const courtSplits = [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]],
  ];

  for (const duos of all4DuoPartitions) {
    const sums = duos.map(([a, b]) => (a.points || 0) + (b.points || 0));

    for (const [[a1, b1], [a2, b2]] of courtSplits) {
      const rA1 = sums[a1];
      const rB1 = sums[b1];
      const rA2 = sums[a2];
      const rB2 = sums[b2];

      const diff1 = Math.abs(rA1 - rB1);
      const diff2 = Math.abs(rA2 - rB2);
      const maxDiff = Math.max(diff1, diff2);

      // Harde bescherming: nooit een zwak duo (<=12, bv. 5+3) tegen een superduo (>=45, bv. 40+30)
      let extremeMismatchPenalty = 0;
      const court1Extreme = Math.min(rA1, rB1) <= 12 && Math.max(rA1, rB1) >= 45;
      const court2Extreme = Math.min(rA2, rB2) <= 12 && Math.max(rA2, rB2) >= 45;
      if (court1Extreme || court2Extreme) {
        extremeMismatchPenalty = 100000;
      }

      // Lineaire balansscore binnen de eerlijke bandbreedte (<=22 verschil),
      // zodat variatie sterker doorweegt dan een klein verschil van 5 vs 10 punten.
      const balanceCost =
        diff1 * 8 + diff2 * 8 + (maxDiff > 22 ? (maxDiff - 22) * 80 : 0);

      // Sterke anti-repeat score voor zowel partners als tegenstanders
      let repeatPenalty = 0;
      for (const [p1, p2] of duos) {
        repeatPenalty += recentDuoPenalty.get(pairKey(p1.id, p2.id)) || 0;
      }
      const matchPairs = [
        [duos[a1], duos[b1]],
        [duos[a2], duos[b2]],
      ];
      for (const [tA, tB] of matchPairs) {
        for (const pa of tA) {
          for (const pb of tB) {
            repeatPenalty += recentOppPenalty.get(pairKey(pa.id, pb.id)) || 0;
          }
        }
      }

      const totalCost = balanceCost + extremeMismatchPenalty + repeatPenalty;

      const court1Avg = (rA1 + rB1) / 2;
      const court2Avg = (rA2 + rB2) / 2;

      const c1 = {
        courtNumber: 1,
        teamA: duos[a1],
        teamB: duos[b1],
        teamARating: rA1,
        teamBRating: rB1,
        diff: diff1,
      };
      const c2 = {
        courtNumber: 2,
        teamA: duos[a2],
        teamB: duos[b2],
        teamARating: rA2,
        teamBRating: rB2,
        diff: diff2,
      };

      const orderedCourts =
        court1Avg >= court2Avg
          ? [c1, c2]
          : [{ ...c2, courtNumber: 1 }, { ...c1, courtNumber: 2 }];

      candidates.push({
        courts: orderedCourts,
        balanceCost,
        repeatPenalty,
        totalCost,
        maxDiff,
      });
    }
  }

  candidates.sort((a, b) => a.totalCost - b.totalCost);

  // Brede maar veilige kandidatenpool zodat elke klik en elke week echt verse teams oplevert
  const bestCost = candidates[0].totalCost;
  const pool = candidates.filter(
    (c) =>
      c.totalCost <= bestCost + 110 &&
      c.maxDiff <= Math.max(22, candidates[0].maxDiff + 4)
  );
  const finalPool = pool.length > 0 ? pool : candidates.slice(0, 8);

  const weights = finalPool.map((c) => 1 / (1 + (c.totalCost - bestCost) / 45));
  const weightSum = weights.reduce((acc, w) => acc + w, 0);
  let pick = rng() * weightSum;
  let chosen = finalPool[0];
  for (let i = 0; i < finalPool.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      chosen = finalPool[i];
      break;
    }
  }

  return chosen;
}

export function swapPlayersInRound(roundMatches, playerId1, playerId2, playersMap) {
  if (!playerId1 || !playerId2 || playerId1 === playerId2) return roundMatches;

  const swapId = (id) => {
    if (id === playerId1) return playerId2;
    if (id === playerId2) return playerId1;
    return id;
  };

  const sumRating = (ids) =>
    ids.reduce((sum, id) => sum + (playersMap.get(id)?.points || 0), 0);

  return roundMatches.map((m) => {
    const teamAIds = (m.teamAIds || []).map(swapId);
    const teamBIds = (m.teamBIds || []).map(swapId);
    return {
      ...m,
      teamAIds,
      teamBIds,
      teamARating: sumRating(teamAIds),
      teamBRating: sumRating(teamBIds),
    };
  });
}

export function getBalanceBadge(diff) {
  if (diff <= 5) return { label: 'Topbalans', tone: 'great', emoji: '🔥' };
  if (diff <= 14) return { label: 'Evenwichtig', tone: 'good', emoji: '✅' };
  if (diff <= 22) return { label: 'Uitdagend', tone: 'warn', emoji: '⚡' };
  return { label: 'David vs Goliath', tone: 'wild', emoji: '⚔️' };
}
