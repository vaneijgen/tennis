// WhatsApp & Klembord deel-hulpfuncties (PM / PMM groei & gebruiksgemak)
import { CONFIG } from './config.js';
import { FANTASY_RULES, FUNNY_AWARDS, cleanMatchdayLabel } from './data/defaultData.js';
import { formatMatchScore } from './matchScore.js';
import { getBalanceBadge } from './shuffler.js';

export function formatDrawForWhatsApp(matchday, dayMatches, playersMap) {
  if (!matchday || !dayMatches?.length) return '';
  const sortedMatches = [...dayMatches].sort(
    (a, b) => (a.roundNumber || 0) - (b.roundNumber || 0) || a.courtNumber - b.courtNumber
  );

  const lines = [`🎾 *DE BEEKERS — Loting ${cleanMatchdayLabel(matchday.label)}*`, ''];

  for (const m of sortedMatches) {
    const a = (m.teamAIds || []).map((id) => playersMap.get(id)?.shortName || id).join(' & ');
    const b = (m.teamBIds || []).map((id) => playersMap.get(id)?.shortName || id).join(' & ');
    const isSingles = (m.teamAIds || []).length === 1 && (m.teamBIds || []).length === 1;
    const typeTag = isSingles ? ' (Enkel)' : '';
    const diff = Math.abs((m.teamARating || 0) - (m.teamBRating || 0));
    const bal = getBalanceBadge(diff);
    const scoreText = m.completed ? ` → *${formatMatchScore(m, ', ')}*` : '';
    lines.push(
      `• Court ${m.courtNumber}${typeTag}: ${a} (${m.teamARating}) vs ${b} (${m.teamBRating})${scoreText} ${bal.emoji}`
    );
  }

  lines.push(
    '',
    `🏆 Vergeet je Fantasy-ploeg en kapitein (2x) niet in te vullen! Aanwezige managers krijgen +${FANTASY_RULES.ATTENDANCE_BONUS} pt extra · Durf je jezelf als kapitein aan te duiden voor de Confidence Booster (2,5x bij winst)? 💪`
  );
  if (CONFIG.APP_URL) lines.push(CONFIG.APP_URL);
  return lines.join('\n').trim();
}

export function formatRecapForWhatsApp(matchday, dayMatches, dayAwards, fantasyBoard, playersMap) {
  const lines = [`🏆 *DE BEEKERS — Uitslagen & Stand (${cleanMatchdayLabel(matchday.label)})*`, ''];

  for (const m of [...dayMatches].sort((a, b) => (a.roundNumber || 0) - (b.roundNumber || 0) || a.courtNumber - b.courtNumber)) {
    if (!m.completed) continue;
    const a = (m.teamAIds || []).map((id) => playersMap.get(id)?.shortName || id).join(' & ');
    const b = (m.teamBIds || []).map((id) => playersMap.get(id)?.shortName || id).join(' & ');
    lines.push(`🎾 Court ${m.courtNumber}: ${a} *${formatMatchScore(m, ', ')}* ${b}`);
  }

  if (dayAwards.length > 0) {
    lines.push('', '🎭 *Awards van de avond:*');
    for (const aw of dayAwards) {
      const def = FUNNY_AWARDS.find((x) => x.key === aw.awardKey);
      const p = playersMap.get(aw.playerId);
      if (def && p) {
        lines.push(`• ${def.emoji} ${def.title}: *${p.shortName}*${aw.note ? ` (${aw.note})` : ''}`);
      }
    }
  }

  const top3 = (fantasyBoard || []).slice(0, 3);
  if (top3.length > 0) {
    lines.push('', '📊 *Fantasy Top 3:*');
    const medals = ['🥇', '🥈', '🥉'];
    top3.forEach((row, i) => {
      lines.push(`${medals[i]} ${row.player.shortName} — *${row.totalPoints} ptn*`);
    });
  }

  if (CONFIG.APP_URL) lines.push('', CONFIG.APP_URL);
  return lines.join('\n').trim();
}
