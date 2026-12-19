// Standaard tennisstatistieken + grappige statistieken
import { FANTASY_RULES, FUNNY_AWARDS } from './data/defaultData.js';
import { evaluateMatchScore } from './matchScore.js';

export function computePlayerStats(players, matches, fantasyPicks, awards, matchdays = []) {
  const byId = new Map();
  const dateByMatchdayId = new Map((matchdays || []).map((md) => [md.id, md.date || '']));

  for (const p of players) {
    byId.set(p.id, {
      player: p,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      setsWon: 0,
      setsLost: 0,
      gamesWon: 0,
      gamesLost: 0,
      bagelsGiven: 0,
      bagelsReceived: 0,
      giantKillerWins: 0,
      currentStreak: 0, // positief = winstreeks, negatief = verliesreeks
      bestStreak: 0,
      partnerStats: new Map(), // partnerId -> { played, wins }
      awardCounts: {}, // awardKey -> count
      captainPickedCount: 0,
      captainCurseCount: 0, // gekozen als kapitein maar verloor zijn match
    });
  }

  const completedMatches = (matches || [])
    .filter((m) => m.completed)
    .sort((a, b) => {
      const dateA = dateByMatchdayId.get(a.matchdayId) || a.matchdayId || '';
      const dateB = dateByMatchdayId.get(b.matchdayId) || b.matchdayId || '';
      return dateA.localeCompare(dateB) || (a.roundNumber - b.roundNumber) || (a.courtNumber - b.courtNumber);
    });

  // Track winst/verlies per speeldag per speler (voor Vloek van de Kapitein)
  const matchdayRecord = new Map(); // `${matchdayId}|${playerId}` -> { wins, losses }
  function recordMatchdayOutcome(matchdayId, playerId, didWin, didLose) {
    const k = `${matchdayId}|${playerId}`;
    const rec = matchdayRecord.get(k) || { wins: 0, losses: 0 };
    if (didWin) rec.wins += 1;
    if (didLose) rec.losses += 1;
    matchdayRecord.set(k, rec);
  }

  for (const m of completedMatches) {
    const res = evaluateMatchScore(m);
    const ratingA = Number(m.teamARating ?? 0);
    const ratingB = Number(m.teamBRating ?? 0);

    const sides = [
      {
        ids: m.teamAIds || [],
        won: res.aWon,
        draw: res.isDraw,
        lost: res.bWon,
        myGames: res.gamesA,
        oppGames: res.gamesB,
        mySets: res.setsWonA,
        oppSets: res.setsWonB,
        myBagels: res.bagelsA,
        oppBagels: res.bagelsB,
        myRating: ratingA,
        oppRating: ratingB,
      },
      {
        ids: m.teamBIds || [],
        won: res.bWon,
        draw: res.isDraw,
        lost: res.aWon,
        myGames: res.gamesB,
        oppGames: res.gamesA,
        mySets: res.setsWonB,
        oppSets: res.setsWonA,
        myBagels: res.bagelsB,
        oppBagels: res.bagelsA,
        myRating: ratingB,
        oppRating: ratingA,
      },
    ];

    for (const side of sides) {
      for (const pid of side.ids) {
        const st = byId.get(pid);
        if (!st) continue;

        st.played += 1;
        st.gamesWon += side.myGames;
        st.gamesLost += side.oppGames;
        st.setsWon += side.mySets;
        st.setsLost += side.oppSets;
        st.bagelsGiven += side.myBagels;
        st.bagelsReceived += side.oppBagels;

        if (side.won) {
          st.wins += 1;
          st.currentStreak = st.currentStreak > 0 ? st.currentStreak + 1 : 1;
          st.bestStreak = Math.max(st.bestStreak, st.currentStreak);
          recordMatchdayOutcome(m.matchdayId, pid, true, false);
          if (side.oppRating - side.myRating >= FANTASY_RULES.GIANT_KILLER_THRESHOLD) {
            st.giantKillerWins += 1;
          }
        } else if (side.draw) {
          st.draws += 1;
          st.currentStreak = 0;
        } else if (side.lost) {
          st.losses += 1;
          st.currentStreak = st.currentStreak < 0 ? st.currentStreak - 1 : -1;
          recordMatchdayOutcome(m.matchdayId, pid, false, true);
        }

        // Partner stats
        const partnerId = side.ids.find((id) => id !== pid);
        if (partnerId) {
          const ps = st.partnerStats.get(partnerId) || { played: 0, wins: 0 };
          ps.played += 1;
          if (side.won) ps.wins += 1;
          st.partnerStats.set(partnerId, ps);
        }
      }
    }
  }

  // Awards tellen
  for (const aw of awards || []) {
    const st = byId.get(aw.playerId);
    if (!st) continue;
    st.awardCounts[aw.awardKey] = (st.awardCounts[aw.awardKey] || 0) + 1;
  }

  // Kapiteinsvloek tellen: enkel als kapitein op die speeldag meer verloor dan won
  for (const pick of fantasyPicks || []) {
    const st = byId.get(pick.captainId);
    if (!st) continue;
    st.captainPickedCount += 1;
    const rec = matchdayRecord.get(`${pick.matchdayId}|${pick.captainId}`);
    if (rec && rec.losses > rec.wins) {
      st.captainCurseCount += 1;
    }
  }

  // Afgeleide cijfers
  const list = [...byId.values()].map((st) => {
    const winPct = st.played > 0 ? Math.round((st.wins / st.played) * 100) : 0;
    const gameDiff = st.gamesWon - st.gamesLost;
    const setDiff = st.setsWon - st.setsLost;

    // Beste partner: geef voorrang aan duo's met >= 2 matchen samen boven een toevallige 1/1
    let bestPartner = null;
    for (const [partnerId, ps] of st.partnerStats.entries()) {
      const pct = ps.wins / ps.played;
      const meetsMin = ps.played >= 2;
      const bestMeetsMin = bestPartner ? bestPartner.played >= 2 : false;
      const isBetter =
        !bestPartner ||
        (meetsMin && !bestMeetsMin) ||
        (meetsMin === bestMeetsMin &&
          (pct > bestPartner.pct ||
            (pct === bestPartner.pct && ps.wins > bestPartner.wins) ||
            (pct === bestPartner.pct && ps.wins === bestPartner.wins && ps.played > bestPartner.played)));
      if (isBetter) {
        const partnerObj = byId.get(partnerId)?.player;
        if (partnerObj) {
          bestPartner = { player: partnerObj, played: ps.played, wins: ps.wins, pct };
        }
      }
    }

    return {
      ...st,
      winPct,
      gameDiff,
      setDiff,
      bestPartner,
    };
  });

  return list.sort(
    (a, b) => b.wins - a.wins || b.winPct - a.winPct || b.setDiff - a.setDiff || b.gameDiff - a.gameDiff
  );
}

/**
 * Genereert speelse Hall of Fame / Grappige Statistieken kaarten.
 */
export function computeFunnyHighlights(playerStatsList) {
  const highlights = [];

  function topBy(fn) {
    let winners = [];
    let bestVal = 0;
    for (const st of playerStatsList) {
      const v = fn(st);
      if (v > bestVal) {
        bestVal = v;
        winners = [st];
      } else if (v > 0 && v === bestVal) {
        winners.push(st);
      }
    }
    if (winners.length === 0) return null;
    const isTie = winners.length > 1;
    const label = isTie
      ? `${winners.map((w) => w.player.shortName).join(' & ')} (gedeeld)`
      : winners[0].player.name;
    return { stat: winners[0], winners, isTie, label, value: bestVal };
  }

  // Reuzendoder
  const gk = topBy((s) => s.giantKillerWins);
  highlights.push({
    emoji: '⚔️',
    title: 'De Reuzendoder',
    subtitle: 'Meeste zeges als underdog (≥10 ptn verschil)',
    winner: gk ? gk.label : 'Nog niemand',
    metric: gk ? `${gk.value}x gestunt` : 'Wacht op eerste stunt',
  });

  // Awards highlights
  for (const aw of FUNNY_AWARDS) {
    const top = topBy((s) => s.awardCounts[aw.key] || 0);
    highlights.push({
      emoji: aw.emoji,
      title: aw.title,
      subtitle: aw.description,
      winner: top ? top.label : 'Nog niemand',
      metric: top ? `${top.value}x gewonnen` : '0x uitgereikt',
    });
  }

  // De Bakker (bagels)
  const baker = topBy((s) => s.bagelsGiven);
  highlights.push({
    emoji: '🥯',
    title: 'De Meesterbakker',
    subtitle: 'Meeste 6-0 bagels uitgedeeld',
    winner: baker ? baker.label : 'Nog niemand',
    metric: baker ? `${baker.value} bagels` : 'Nog geen 6-0',
  });

  // Vloek van de Kapitein
  const curse = topBy((s) => s.captainCurseCount);
  highlights.push({
    emoji: '🏴‍☠️',
    title: 'Vloek van de Kapitein',
    subtitle: 'Gekozen als Kapitein (2x) maar verloor tóch',
    winner: curse ? curse.label : 'Niemand vervloekt',
    metric: curse ? `${curse.value}x pech` : 'Veilige keuze',
  });

  // Super-Gast (Katleen / andere gasten)
  const guests = playerStatsList.filter((s) => s.player.isReplacement && s.played > 0);
  const topGuest = guests.sort((a, b) => b.wins - a.wins || b.played - a.played)[0];
  highlights.push({
    emoji: '⭐',
    title: 'Super-Gast',
    subtitle: 'Beste statistieken onder de gasten',
    winner: topGuest ? topGuest.player.name : 'Gasten staan klaar!',
    metric: topGuest ? `${topGuest.wins}W / ${topGuest.played}G (${topGuest.winPct}%)` : 'Nog niet meegespeeld',
  });

  return highlights;
}
