// Standaard tennisstatistieken + grappige statistieken
import { FANTASY_RULES, FUNNY_AWARDS } from './data/defaultData.js';

export function computePlayerStats(players, matches, fantasyPicks, awards) {
  const byId = new Map();

  for (const p of players) {
    byId.set(p.id, {
      player: p,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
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
    .sort((a, b) => (a.matchdayId || '').localeCompare(b.matchdayId || '') || (a.roundNumber - b.roundNumber));

  // Track wie er per speeldag won of verloor (voor Vloek van de Kapitein)
  const playerLostMatchday = new Set(); // `${matchdayId}|${playerId}`

  for (const m of completedMatches) {
    const scoreA = Number(m.scoreA ?? 0);
    const scoreB = Number(m.scoreB ?? 0);
    const ratingA = Number(m.teamARating ?? 0);
    const ratingB = Number(m.teamBRating ?? 0);

    const sides = [
      {
        ids: m.teamAIds || [],
        myScore: scoreA,
        oppScore: scoreB,
        myRating: ratingA,
        oppRating: ratingB,
      },
      {
        ids: m.teamBIds || [],
        myScore: scoreB,
        oppScore: scoreA,
        myRating: ratingB,
        oppRating: ratingA,
      },
    ];

    for (const side of sides) {
      const won = side.myScore > side.oppScore;
      const draw = side.myScore === side.oppScore;
      const lost = side.myScore < side.oppScore;

      for (const pid of side.ids) {
        const st = byId.get(pid);
        if (!st) continue;

        st.played += 1;
        st.gamesWon += side.myScore;
        st.gamesLost += side.oppScore;

        if (won) {
          st.wins += 1;
          st.currentStreak = st.currentStreak > 0 ? st.currentStreak + 1 : 1;
          st.bestStreak = Math.max(st.bestStreak, st.currentStreak);
          if (side.oppScore === 0 && side.myScore >= 6) st.bagelsGiven += 1;
          if (side.oppRating - side.myRating >= FANTASY_RULES.GIANT_KILLER_THRESHOLD) {
            st.giantKillerWins += 1;
          }
        } else if (draw) {
          st.draws += 1;
          st.currentStreak = 0;
        } else if (lost) {
          st.losses += 1;
          st.currentStreak = st.currentStreak < 0 ? st.currentStreak - 1 : -1;
          if (side.myScore === 0 && side.oppScore >= 6) st.bagelsReceived += 1;
          playerLostMatchday.add(`${m.matchdayId}|${pid}`);
        }

        // Partner stats
        const partnerId = side.ids.find((id) => id !== pid);
        if (partnerId) {
          const ps = st.partnerStats.get(partnerId) || { played: 0, wins: 0 };
          ps.played += 1;
          if (won) ps.wins += 1;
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

  // Kapiteinsvloek tellen
  for (const pick of fantasyPicks || []) {
    const st = byId.get(pick.captainId);
    if (!st) continue;
    st.captainPickedCount += 1;
    if (playerLostMatchday.has(`${pick.matchdayId}|${pick.captainId}`)) {
      st.captainCurseCount += 1;
    }
  }

  // Afgeleide cijfers
  const list = [...byId.values()].map((st) => {
    const winPct = st.played > 0 ? Math.round((st.wins / st.played) * 100) : 0;
    const gameDiff = st.gamesWon - st.gamesLost;

    // Beste partner (min. 1 match samen)
    let bestPartner = null;
    for (const [partnerId, ps] of st.partnerStats.entries()) {
      const pct = ps.wins / ps.played;
      if (
        !bestPartner ||
        pct > bestPartner.pct ||
        (pct === bestPartner.pct && ps.wins > bestPartner.wins)
      ) {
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
      bestPartner,
    };
  });

  return list.sort((a, b) => b.wins - a.wins || b.winPct - a.winPct || b.gameDiff - a.gameDiff);
}

/**
 * Genereert speelse Hall of Fame / Grappige Statistieken kaarten.
 */
export function computeFunnyHighlights(playerStatsList) {
  const highlights = [];

  function topBy(fn) {
    let best = null;
    let bestVal = 0;
    for (const st of playerStatsList) {
      const v = fn(st);
      if (v > bestVal) {
        bestVal = v;
        best = st;
      }
    }
    return best ? { stat: best, value: bestVal } : null;
  }

  // Reuzendoder
  const gk = topBy((s) => s.giantKillerWins);
  highlights.push({
    emoji: '⚔️',
    title: 'De Reuzendoder',
    subtitle: 'Meeste zeges als underdog (≥10 ptn verschil)',
    winner: gk ? gk.stat.player.name : 'Nog niemand',
    metric: gk ? `${gk.value}x gestunt` : 'Wacht op eerste stunt',
  });

  // Awards highlights
  for (const aw of FUNNY_AWARDS) {
    const top = topBy((s) => s.awardCounts[aw.key] || 0);
    highlights.push({
      emoji: aw.emoji,
      title: aw.title,
      subtitle: aw.description,
      winner: top ? top.stat.player.name : 'Nog niemand',
      metric: top ? `${top.value}x gewonnen` : '0x uitgereikt',
    });
  }

  // De Bakker (bagels)
  const baker = topBy((s) => s.bagelsGiven);
  highlights.push({
    emoji: '🥯',
    title: 'De Meesterbakker',
    subtitle: 'Meeste 6-0 bagels uitgedeeld',
    winner: baker ? baker.stat.player.name : 'Nog niemand',
    metric: baker ? `${baker.value} bagels` : 'Nog geen 6-0',
  });

  // Vloek van de Kapitein
  const curse = topBy((s) => s.captainCurseCount);
  highlights.push({
    emoji: '🏴‍☠️',
    title: 'Vloek van de Kapitein',
    subtitle: 'Gekozen als Kapitein (2x) maar verloor tóch',
    winner: curse ? curse.stat.player.name : 'Niemand vervloekt',
    metric: curse ? `${curse.value}x pech` : 'Veilige keuze',
  });

  // Super-Gast (Kathleen / Sam / andere gasten)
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
