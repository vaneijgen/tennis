// Standaard tennisstatistieken + grappige statistieken
import { FANTASY_RULES, FUNNY_AWARDS } from './data/defaultData.js';
import { evaluateMatchScore, formatMatchScore } from './matchScore.js';

export function computePlayerStats(players, matches, fantasyPicks, awards, matchdays = []) {
  const byId = new Map();
  const matchdayById = new Map((matchdays || []).map((md) => [md.id, md]));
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
      partnerStats: new Map(), // partnerId -> { played, wins, draws, losses, gamesWon, gamesLost }
      opponentStats: new Map(), // opponentId -> { played, wins, draws, losses, gamesWon, gamesLost }
      recentMatches: [], // laatste 5 matchen (nieuwste eerst)
      awardCounts: {}, // awardKey -> count
      captainPickedCount: 0,
      captainCurseCount: 0, // gekozen als kapitein maar verloor zijn match
    });
  }

  const completedMatches = (matches || [])
    .filter((m) => m.completed)
    .sort((a, b) => {
      const dateA = dateByMatchdayId.get(a.matchdayId) || a.date || a.matchdayId || '';
      const dateB = dateByMatchdayId.get(b.matchdayId) || b.date || b.matchdayId || '';
      return dateA.localeCompare(dateB) || ((a.roundNumber || 0) - (b.roundNumber || 0)) || ((a.courtNumber || 0) - (b.courtNumber || 0));
    });

  // Track winst/verlies per speeldag per speler (voor Vloek van de Kapitein)
  const matchdayRecord = new Map(); // `${matchdayId}|${playerId}` -> { wins, losses }
  function recordMatchdayOutcome(matchdayId, playerId, didWin, didLose) {
    if (!matchdayId) return;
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
    const md = matchdayById.get(m.matchdayId);
    const matchDate = md?.date || m.date || '';
    const matchLabel = md?.label || m.label || matchDate || 'Speeldag';

    const sides = [
      {
        ids: m.teamAIds || [],
        oppIds: m.teamBIds || [],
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
        scoreText: formatMatchScore(m, ', '),
      },
      {
        ids: m.teamBIds || [],
        oppIds: m.teamAIds || [],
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
        scoreText: formatMatchScore(
          { ...m, sets: (res.sets || []).map((s) => ({ a: s.b, b: s.a })) },
          ', '
        ),
      },
    ];

    for (const side of sides) {
      const outcome = side.won ? 'W' : side.lost ? 'V' : 'G';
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
        const partnerIds = side.ids.filter((id) => id !== pid);
        for (const partnerId of partnerIds) {
          const ps = st.partnerStats.get(partnerId) || {
            played: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            gamesWon: 0,
            gamesLost: 0,
          };
          ps.played += 1;
          if (side.won) ps.wins += 1;
          else if (side.draw) ps.draws += 1;
          else if (side.lost) ps.losses += 1;
          ps.gamesWon += side.myGames;
          ps.gamesLost += side.oppGames;
          st.partnerStats.set(partnerId, ps);
        }

        // Tegenstander stats (bij dubbel tellen beide tegenstanders elk +1 mee)
        for (const oppId of side.oppIds) {
          if (oppId === pid) continue;
          const os = st.opponentStats.get(oppId) || {
            played: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            gamesWon: 0,
            gamesLost: 0,
          };
          os.played += 1;
          if (side.won) os.wins += 1;
          else if (side.draw) os.draws += 1;
          else if (side.lost) os.losses += 1;
          os.gamesWon += side.myGames;
          os.gamesLost += side.oppGames;
          st.opponentStats.set(oppId, os);
        }

        st.recentMatches.push({
          matchId: m.id,
          matchdayId: m.matchdayId,
          date: matchDate,
          label: matchLabel,
          roundNumber: m.roundNumber,
          courtNumber: m.courtNumber,
          outcome,
          score: side.scoreText,
          gamesWon: side.myGames,
          gamesLost: side.oppGames,
          partnerIds,
          opponentIds: side.oppIds.filter((id) => id !== pid),
          isCasual: Boolean(m.isCasual),
          isSingles: (m.teamAIds?.length || 0) === 1 && (m.teamBIds?.length || 0) === 1,
        });
      }
    }
  }

  // Awards tellen
  for (const aw of awards || []) {
    const st = byId.get(aw.playerId);
    if (!st) continue;
    st.awardCounts[aw.awardKey] = (st.awardCounts[aw.awardKey] || 0) + 1;
  }

  // Kapiteinsvloek & aantal keer gekozen tellen (enkel voor gespeelde speeldagen)
  const playedMatchdayIds = new Set(completedMatches.map((m) => m.matchdayId).filter(Boolean));
  for (const pick of fantasyPicks || []) {
    if (!playedMatchdayIds.has(pick.matchdayId)) continue;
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
    const partnerRows = [];
    for (const [partnerId, ps] of st.partnerStats.entries()) {
      const partnerObj = byId.get(partnerId)?.player;
      if (!partnerObj) continue;
      const pct = ps.played > 0 ? ps.wins / ps.played : 0;
      const row = { player: partnerObj, ...ps, pct, winPct: Math.round(pct * 100), gameDiff: ps.gamesWon - ps.gamesLost };
      partnerRows.push(row);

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
        bestPartner = row;
      }
    }
    partnerRows.sort(
      (a, b) => b.wins - a.wins || b.winPct - a.winPct || b.gameDiff - a.gameDiff || b.played - a.played
    );

    // Tegenstander-statistieken: favoriete tegenstander & angstgegner
    let bestOpponent = null;
    let nemesis = null;
    const opponentRows = [];
    for (const [oppId, os] of st.opponentStats.entries()) {
      const oppObj = byId.get(oppId)?.player;
      if (!oppObj) continue;
      const pct = os.played > 0 ? os.wins / os.played : 0;
      const row = { player: oppObj, ...os, pct, winPct: Math.round(pct * 100), gameDiff: os.gamesWon - os.gamesLost };
      opponentRows.push(row);

      if (os.wins > 0) {
        const betterFav =
          !bestOpponent ||
          os.wins > bestOpponent.wins ||
          (os.wins === bestOpponent.wins && row.pct > bestOpponent.pct) ||
          (os.wins === bestOpponent.wins && row.pct === bestOpponent.pct && row.gameDiff > bestOpponent.gameDiff) ||
          (os.wins === bestOpponent.wins && row.pct === bestOpponent.pct && row.gameDiff === bestOpponent.gameDiff && os.played > bestOpponent.played);
        if (betterFav) bestOpponent = row;
      }

      if (os.losses > 0) {
        const worseNem =
          !nemesis ||
          os.losses > nemesis.losses ||
          (os.losses === nemesis.losses && row.pct < nemesis.pct) ||
          (os.losses === nemesis.losses && row.pct === nemesis.pct && row.gameDiff < nemesis.gameDiff) ||
          (os.losses === nemesis.losses && row.pct === nemesis.pct && row.gameDiff === nemesis.gameDiff && os.played > nemesis.played);
        if (worseNem) nemesis = row;
      }
    }
    opponentRows.sort(
      (a, b) => b.wins - a.wins || b.winPct - a.winPct || b.gameDiff - a.gameDiff || b.played - a.played
    );

    return {
      ...st,
      winPct,
      gameDiff,
      setDiff,
      bestPartner,
      bestOpponent,
      nemesis,
      partnerRows,
      opponentRows,
      recentMatches: [...st.recentMatches].reverse().slice(0, 5),
    };
  });

  return list.sort(
    (a, b) => b.wins - a.wins || b.winPct - a.winPct || b.setDiff - a.setDiff || b.gameDiff - a.gameDiff
  );
}

/**
 * Geeft de onderlinge balans (samen & tegen elkaar) vanuit het perspectief van `viewerStat`.
 */
export function getHeadToHeadSummary(viewerStat, targetPlayerId) {
  if (!viewerStat || !targetPlayerId || viewerStat.player?.id === targetPlayerId) return null;
  const together = viewerStat.partnerStats?.get(targetPlayerId) || null;
  const against = viewerStat.opponentStats?.get(targetPlayerId) || null;
  if (!together && !against) return null;
  return { together, against };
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
