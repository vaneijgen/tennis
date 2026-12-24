import test from 'node:test';
import assert from 'node:assert/strict';

import { CONFIG } from '../js/config.js';
import {
  DEFAULT_PLAYERS,
  FANTASY_RULES,
  FUNNY_AWARDS,
  addDaysISO,
  buildCalendarMonthCells,
  cleanMatchdayLabel,
  createSeedState,
  formatDutchMonthYear,
  formatDutchShortWeekday,
  formatLocalISO,
  formatMatchdayLabel,
  parseISODate,
} from '../js/data/defaultData.js';
import { shuffleBalancedMatches, swapPlayersInRound } from '../js/shuffler.js';
import {
  buildFantasyLeaderboard,
  calculateManagerMatchdayScore,
  calculateMatchdayPlayerScores,
  computeFantasyScout,
  getFantasyBudget,
  getFantasyDeadlineLabel,
  hasFantasyDraft,
  isFantasyClosed,
  validateFantasyPick,
} from '../js/fantasy.js';
import { computeFunnyHighlights, computePlayerStats, getHeadToHeadSummary } from '../js/stats.js';
import { evaluateMatchScore, formatMatchScore } from '../js/matchScore.js';
import { formatDrawForWhatsApp, formatRecapForWhatsApp } from '../js/share.js';
import { exportStateBackup, hashPinLocal, store } from '../js/store.js';
import { getAllStatsMatches, isDoublesMatch, isSinglesMatch } from '../js/ui/utils.js';

const CORE_8 = DEFAULT_PLAYERS.filter((p) => !p.isReplacement);
const PLAYERS_MAP = new Map(DEFAULT_PLAYERS.map((p) => [p.id, p]));

test('Schone start: geen geschiedenis, vaste gasten Katleen (55), Stef (35) & Sam (10)', () => {
  const seed = createSeedState();
  assert.equal(seed.matches.length, 0);
  assert.equal(seed.fantasyPicks.length, 0);
  assert.equal(seed.awards.length, 0);
  assert.equal(seed.matchdays.length, 1);
  assert.equal(seed.matchdays[0].status, 'open');
  assert.equal(seed.matchdays[0].attendingPlayerIds.length, 0);
  assert.equal(/^Woensdag\s+wo\s+/i.test(seed.matchdays[0].label), false, 'Geen dubbele woensdag in datumlabel');

  const katleen = seed.players.find((p) => p.id === 'katleen');
  assert.ok(katleen, 'Katleen Swennen moet aanwezig zijn');
  assert.equal(katleen.points, 55);
  assert.equal(katleen.tennisstatsId, '954486');
  const sam = seed.players.find((p) => p.id === 'sam');
  assert.ok(sam, 'Sam Aerts moet aanwezig zijn');
  assert.equal(sam.points, 10);
  assert.equal(sam.tennisstatsId, '947842');
  assert.equal(sam.isReplacement, true);
  const stef = seed.players.find((p) => p.id === 'stef');
  assert.ok(stef, 'Stef Paredis moet aanwezig zijn');
  assert.equal(stef.points, 35);
  assert.equal(stef.tennisstatsId, '929231');
  assert.equal(stef.isReplacement, true);
});

test('Shuffler vormt altijd 2 courts met 8 unieke spelers en zet NOOIT 5+3 tegen 40+30', () => {
  for (let i = 0; i < 200; i++) {
    const res = shuffleBalancedMatches(CORE_8, []);
    assert.equal(res.courts.length, 2);

    const allIds = res.courts.flatMap((c) => [...c.teamA, ...c.teamB].map((p) => p.id));
    assert.equal(new Set(allIds).size, 8);

    for (const court of res.courts) {
      const minRating = Math.min(court.teamARating, court.teamBRating);
      const maxRating = Math.max(court.teamARating, court.teamBRating);
      assert.ok(
        !(minRating <= 12 && maxRating >= 45),
        `Ongelijke match gedetecteerd: ${minRating} vs ${maxRating}`
      );
      assert.ok(court.diff <= 22, `Verschil op court ${court.courtNumber} te groot: ${court.diff}`);
    }
  }
});

test('Shuffler mixt sterk van week tot week (niet telkens dezelfde duo’s)', () => {
  const history = [];
  const uniqueDuos = new Set();
  let prevSignature = '';

  for (let week = 1; week <= 6; week++) {
    const res = shuffleBalancedMatches(CORE_8, history);
    const sig = res.courts
      .map((c) => {
        const a = c.teamA.map((p) => p.id).sort().join('+');
        const b = c.teamB.map((p) => p.id).sort().join('+');
        uniqueDuos.add(a);
        uniqueDuos.add(b);
        return [a, b].sort().join('vs');
      })
      .sort()
      .join('|');

    assert.notEqual(sig, prevSignature, `Week ${week} mag niet identiek zijn aan week ${week - 1}`);
    prevSignature = sig;

    for (const c of res.courts) {
      history.push({
        teamAIds: c.teamA.map((p) => p.id),
        teamBIds: c.teamB.map((p) => p.id),
      });
    }
  }
  assert.ok(uniqueDuos.size >= 12, `Te weinig variatie over 6 weken: slechts ${uniqueDuos.size} unieke duo’s`);
});

test('Shuffler werkt ook evenwichtig als gast Katleen Swennen (55 ptn) meespeelt', () => {
  const katleen = DEFAULT_PLAYERS.find((p) => p.id === 'katleen');
  // Vervang Maarten (40) door Katleen (55)
  const withKatleen = [...CORE_8.filter((p) => p.id !== 'maarten'), katleen];
  assert.equal(withKatleen.length, 8);

  for (let i = 0; i < 50; i++) {
    const res = shuffleBalancedMatches(withKatleen, []);
    for (const court of res.courts) {
      const minRating = Math.min(court.teamARating, court.teamBRating);
      const maxRating = Math.max(court.teamARating, court.teamBRating);
      assert.ok(!(minRating <= 12 && maxRating >= 45));
      assert.ok(court.diff <= 22, `Onbalans met Katleen: Δ${court.diff}`);
    }
  }
});

test('Handmatig spelers wisselen (swapPlayersInRound) herberekent teamratings correct', () => {
  const roundMatches = [
    {
      id: 'm1',
      courtNumber: 1,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'dirk'],
      teamARating: 43,
      teamBRating: 40,
    },
    {
      id: 'm2',
      courtNumber: 2,
      teamAIds: ['tim', 'tom'],
      teamBIds: ['bjorn', 'berty'],
      teamARating: 30,
      teamBRating: 10,
    },
  ];

  const swapped = swapPlayersInRound(roundMatches, 'joris', 'tom', PLAYERS_MAP);
  assert.deepEqual(swapped[0].teamAIds, ['maarten', 'tom']);
  assert.equal(swapped[0].teamARating, 45);
  assert.deepEqual(swapped[1].teamAIds, ['tim', 'joris']);
  assert.equal(swapped[1].teamARating, 28);
});

test('Fantasy validatie bewaakt budget (65 ptn), min 2 / max 4 spelers en geldige Kapitein', () => {
  const overBudget = validateFantasyPick(['maarten', 'bert', 'tom', 'joris'], 'maarten', PLAYERS_MAP);
  assert.equal(overBudget.valid, false);

  // 1 speler is te weinig
  assert.equal(validateFantasyPick(['maarten'], 'maarten', PLAYERS_MAP).valid, false);

  // 2 spelers (Katleen 55 + Dirk 10 = 65) is nu geldig!
  const twoPlayers = validateFantasyPick(['katleen', 'dirk'], 'katleen', PLAYERS_MAP);
  assert.equal(twoPlayers.valid, true);
  assert.equal(twoPlayers.totalCost, 65);

  // 4 spelers binnen 65 is geldig
  const ok = validateFantasyPick(['maarten', 'dirk', 'tom', 'bjorn'], 'dirk', PLAYERS_MAP);
  assert.equal(ok.valid, true);
  assert.equal(ok.totalCost, 60);

  // 5 spelers is te veel
  assert.equal(
    validateFantasyPick(['dirk', 'tom', 'bjorn', 'berty', 'joris'], 'dirk', PLAYERS_MAP).valid,
    false
  );

  const badCap = validateFantasyPick(['maarten', 'dirk', 'tom', 'bjorn'], 'bert', PLAYERS_MAP);
  assert.equal(badCap.valid, false);
});

test('Fantasy puntentelling rekent winst, gelijkspel, games, bagel, reuzendoder, awards en 2x kapitein uit', () => {
  const matches = [
    {
      id: 'm1',
      matchdayId: 'md1',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['bjorn', 'berty'],
      teamBIds: ['tim', 'tom'],
      teamARating: 10,
      teamBRating: 30,
      scoreA: 6,
      scoreB: 0,
      completed: true,
    },
    {
      id: 'm2',
      matchdayId: 'md1',
      roundNumber: 1,
      courtNumber: 2,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'dirk'],
      teamARating: 43,
      teamBRating: 40,
      scoreA: 5,
      scoreB: 5,
      completed: true,
    },
  ];
  const awards = [
    { id: 'a1', matchdayId: 'md1', awardKey: 'derde_helft', playerId: 'berty' },
  ];

  const scores = calculateMatchdayPlayerScores('md1', matches, awards);
  // Berty: 2 (gespeeld) + 10 (winst) + 3 (1 set) + 6 (bagel) + 8 (reuzendoder) + 6 (games) + 3 (award) = 38
  assert.equal(scores.get('berty').total, 38);
  assert.equal(scores.get('maarten').total, 12);

  const pick = {
    pickedPlayerIds: ['berty', 'bjorn', 'tim', 'tom'],
    captainId: 'berty',
  };
  const mgr = calculateManagerMatchdayScore(pick, scores);
  // 38*2 + 35 + 2 + 2 = 115
  assert.equal(mgr.total, 115);
});

test('Fantasy Scout & WhatsApp formatters werken met gespeelde wedstrijden', () => {
  const md = { id: 'md1', date: '2026-12-16', label: 'Woensdag 16 dec', status: 'completed' };
  const matches = [
    {
      id: 'm1',
      matchdayId: 'md1',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'dirk'],
      teamARating: 43,
      teamBRating: 40,
      scoreA: 6,
      scoreB: 4,
      completed: true,
    },
    {
      id: 'm2',
      matchdayId: 'md1',
      roundNumber: 1,
      courtNumber: 2,
      teamAIds: ['tim', 'tom'],
      teamBIds: ['bjorn', 'berty'],
      teamARating: 30,
      teamBRating: 10,
      scoreA: 4,
      scoreB: 6,
      completed: true,
    },
  ];
  const picks = [
    {
      id: 'fp1',
      matchdayId: 'md1',
      managerId: 'berty',
      pickedPlayerIds: ['maarten', 'dirk', 'berty', 'joris'],
      captainId: 'berty',
      totalCost: 58,
    },
  ];
  const awards = [
    { id: 'a1', matchdayId: 'md1', awardKey: 'derde_helft', playerId: 'dirk', note: 'Top' },
  ];

  const scout = computeFantasyScout(DEFAULT_PLAYERS, [md], matches, awards, CORE_8.map((p) => p.id));
  assert.ok(scout.goldenTip);
  assert.ok(['berty', 'bjorn', 'joris'].includes(scout.goldenTip.player.id));

  const board = buildFantasyLeaderboard(DEFAULT_PLAYERS, [md], matches, picks, awards);
  const drawText = formatDrawForWhatsApp(md, matches, PLAYERS_MAP);
  assert.match(drawText, /DE BEEKERS/);
  assert.equal(/TENNIS OP WOENSDAG/i.test(drawText), false);
  assert.equal(/\bRonde\s+\d+/i.test(drawText), false);
  assert.match(drawText, /Confidence Booster/);
  assert.match(drawText, /Court 1/);

  const recapText = formatRecapForWhatsApp(md, matches, awards, board, PLAYERS_MAP);
  assert.match(recapText, /DE BEEKERS/);
  assert.equal(/TENNIS OP WOENSDAG/i.test(recapText), false);
  assert.equal(/\bR\d+\s+Court/i.test(recapText), false);
  assert.match(recapText, /Awards van de avond/);
  assert.match(recapText, /Fantasy Top 3/);

  const stats = computePlayerStats(DEFAULT_PLAYERS, matches, picks, awards);
  const funny = computeFunnyHighlights(stats);
  assert.equal(stats.length, DEFAULT_PLAYERS.length);
  assert.ok(funny.length >= 8);
});

test('PBKDF2 PIN hashing & JSON Backup (AppSec / Privacy)', async () => {
  const h1 = await hashPinLocal('berty', '1234');
  const h2 = await hashPinLocal('berty', '1234');
  const hOtherUser = await hashPinLocal('maarten', '1234');
  const hOtherPin = await hashPinLocal('berty', '9999');

  assert.equal(h1, h2);
  assert.notEqual(h1, hOtherUser);
  assert.notEqual(h1, hOtherPin);

  const seed = createSeedState();
  seed.players[0].pinHash = h1;
  const backup = JSON.parse(exportStateBackup(seed));
  for (const p of backup.players) {
    assert.equal('pinHash' in p, false);
  }
});

test('Fantasy sluit automatisch op woensdag om 20:00 of zodra een match is afgewerkt', () => {
  const md = { id: 'md-wed', date: '2026-12-16', status: 'open' };
  assert.equal(isFantasyClosed(md, new Date(2026, 11, 16, 19, 59, 0), []), false);
  assert.equal(isFantasyClosed(md, new Date(2026, 11, 16, 20, 0, 0), []), true);
  assert.equal(isFantasyClosed(md, new Date(2026, 11, 16, 20, 30, 0), []), true);
  // Ook voor 20:00 gesloten als er al een uitslag is ingevuld
  assert.equal(
    isFantasyClosed(md, new Date(2026, 11, 16, 19, 30, 0), [
      { matchdayId: 'md-wed', completed: true },
    ]),
    true
  );

  // Dinsdag 23:23 -> moet "Sluit morgen om 20:00" zeggen (niet "vandaag"!)
  assert.match(getFantasyDeadlineLabel(md, new Date(2026, 11, 15, 23, 23, 0), []), /Sluit morgen om 20:00/);
  // Woensdag 15:00 -> "Sluit vandaag om 20:00"
  assert.match(getFantasyDeadlineLabel(md, new Date(2026, 11, 16, 15, 0, 0), []), /Sluit vandaag om 20:00/);
});

test('Gasten toevoegen (met optionele punten) en veilig verwijderen', async () => {
  const prevUrl = CONFIG.SUPABASE_URL;
  CONFIG.SUPABASE_URL = '';
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };

  try {
    const state = createSeedState();
    const g1 = await store.addReplacementPlayer(state, 'Pieter Peeters', '');
    assert.equal(g1.points, 10, 'Leeg puntenveld moet standaard 10 ptn geven');

    const g2 = await store.addReplacementPlayer(state, 'Sofie', 22);
    assert.equal(g2.points, 22, 'Opgegeven punten moeten onthouden worden');

    await store.deleteGuestPlayer(state, g1.id);
    assert.equal(state.players.some((p) => p.id === g1.id), false);

    state.matches.push({ id: 'm-g2', teamAIds: [g2.id, 'berty'], teamBIds: ['tom', 'joris'] });
    await assert.rejects(() => store.deleteGuestPlayer(state, g2.id));
  } finally {
    CONFIG.SUPABASE_URL = prevUrl;
  }
});

test('Awards: Service Kanon (+3), Pechvogel (+2) en Geluksvogel (-2) tellen correct mee', () => {
  const serviceKanon = FUNNY_AWARDS.find((a) => a.key === 'service_kanon');
  const geluksvogel = FUNNY_AWARDS.find((a) => a.key === 'netband');
  const pechvogel = FUNNY_AWARDS.find((a) => a.key === 'pechvogel');

  assert.ok(serviceKanon && serviceKanon.fantasyPoints > 0, 'Service Kanon moet positieve punten geven');
  assert.ok(geluksvogel && geluksvogel.fantasyPoints < 0, 'Geluksvogel moet punten aftrekken');
  assert.ok(pechvogel && pechvogel.fantasyPoints > 0, 'Pechvogel moet punten bijtellen');

  const matches = [
    {
      id: 'm-aw',
      matchdayId: 'md-aw',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'dirk'],
      teamARating: 43,
      teamBRating: 40,
      scoreA: 6,
      scoreB: 4,
      completed: true,
    },
  ];
  const awards = [
    { id: 'aw1', matchdayId: 'md-aw', awardKey: 'service_kanon', playerId: 'maarten' },
    { id: 'aw2', matchdayId: 'md-aw', awardKey: 'netband', playerId: 'bert' },
    { id: 'aw3', matchdayId: 'md-aw', awardKey: 'pechvogel', playerId: 'dirk' },
  ];

  const scores = calculateMatchdayPlayerScores('md-aw', matches, awards);
  // Maarten: 2 (gespeeld) + 10 (winst) + 3 (1 set) + 6 (games) + 3 (Service Kanon) = 24
  assert.equal(scores.get('maarten').total, 24);
  // Bert: 2 (gespeeld) + 4 (games) - 2 (Geluksvogel) = 4
  assert.equal(scores.get('bert').total, 4);
  // Dirk: 2 (gespeeld) + 4 (games) + 2 (Pechvogel) = 8
  assert.equal(scores.get('dirk').total, 8);
});

test('Shuffler ondersteunt 4 spelers (1 dubbel) en 6 spelers (1 dubbel + 1 enkel)', () => {
  // 4 spelers -> 1 dubbel
  const fourPlayers = CORE_8.slice(0, 4);
  for (let i = 0; i < 30; i++) {
    const res4 = shuffleBalancedMatches(fourPlayers, []);
    assert.equal(res4.courts.length, 1);
    assert.equal(res4.courts[0].teamA.length, 2);
    assert.equal(res4.courts[0].teamB.length, 2);
    const ids4 = [...res4.courts[0].teamA, ...res4.courts[0].teamB].map((p) => p.id);
    assert.equal(new Set(ids4).size, 4);
  }

  // 6 spelers -> 1 dubbel (Court 1) + 1 enkel (Court 2)
  const sixPlayers = CORE_8.slice(0, 6);
  for (let i = 0; i < 50; i++) {
    const res6 = shuffleBalancedMatches(sixPlayers, []);
    assert.equal(res6.courts.length, 2);
    assert.equal(res6.courts[0].courtNumber, 1);
    assert.equal(res6.courts[0].teamA.length, 2);
    assert.equal(res6.courts[0].teamB.length, 2);
    assert.equal(res6.courts[1].courtNumber, 2);
    assert.equal(res6.courts[1].teamA.length, 1);
    assert.equal(res6.courts[1].teamB.length, 1);
    const ids6 = res6.courts.flatMap((c) => [...c.teamA, ...c.teamB].map((p) => p.id));
    assert.equal(new Set(ids6).size, 6);
  }

  // Ongeldige aantallen moeten een fout geven
  assert.throws(() => shuffleBalancedMatches(CORE_8.slice(0, 3), []));
  assert.throws(() => shuffleBalancedMatches(CORE_8.slice(0, 5), []));
  assert.throws(() => shuffleBalancedMatches(CORE_8.slice(0, 7), []));
});

test('Fantasy Confidence Booster geeft 2,5x op eigen score enkel als je wint als kapitein', () => {
  const matches = [
    {
      id: 'm-cb',
      matchdayId: 'md-cb',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'dirk'],
      teamARating: 43,
      teamBRating: 40,
      scoreA: 6,
      scoreB: 4,
      completed: true,
    },
  ];
  const scores = calculateMatchdayPlayerScores('md-cb', matches, []);
  // Maarten: 21, Joris: 21 (gewonnen), Bert: 6 (verloren), Dirk: 6 (verloren)

  // Zelf gekozen als kapitein + gewonnen -> 2,5x afgerond (21*2 + round(21*0.5) = 42 + 11 = 53)
  const selfCapWin = calculateManagerMatchdayScore(
    { managerId: 'joris', pickedPlayerIds: ['maarten', 'joris'], captainId: 'joris' },
    scores
  );
  const expectedBonus = Math.round(21 * (FANTASY_RULES.CONFIDENCE_BOOSTER_MULTIPLIER - 2));
  assert.equal(selfCapWin.confidenceBoosterPoints, expectedBonus);
  assert.equal(selfCapWin.total, 21 + 21 * 2 + expectedBonus);

  // Zelf gekozen als kapitein + gewonnen, maar dubbele ID in array -> wordt ontdubbeld
  const deduped = calculateManagerMatchdayScore(
    { managerId: 'joris', pickedPlayerIds: ['maarten', 'joris', 'joris'], captainId: 'joris' },
    scores
  );
  assert.equal(deduped.total, selfCapWin.total);

  // Zelf gekozen als kapitein + VERLOREN -> geen booster (enkel 2x)
  const selfCapLoss = calculateManagerMatchdayScore(
    { managerId: 'bert', pickedPlayerIds: ['bert', 'maarten'], captainId: 'bert' },
    scores
  );
  assert.equal(selfCapLoss.confidenceBoosterPoints, 0);
  assert.equal(selfCapLoss.total, 6 * 2 + 21);

  // Zelf gekozen maar GEEN kapitein -> geen booster
  const selfNoCap = calculateManagerMatchdayScore(
    { managerId: 'joris', pickedPlayerIds: ['maarten', 'joris'], captainId: 'maarten' },
    scores
  );
  assert.equal(selfNoCap.confidenceBoosterPoints, 0);
  assert.equal(selfNoCap.total, 21 * 2 + 21);

  // Zelf gekozen als kapitein maar NIET gespeeld -> geen booster
  const notPlayed = calculateManagerMatchdayScore(
    { managerId: 'berty', pickedPlayerIds: ['berty', 'maarten'], captainId: 'berty' },
    scores
  );
  assert.equal(notPlayed.confidenceBoosterPoints, 0);
  assert.equal(notPlayed.total, 21);

  // 2 rondes: 1W 1V (gelijk) -> geen booster; 5-5 gelijkspel -> geen booster
  const drawScores = calculateMatchdayPlayerScores(
    'md-draw',
    [
      {
        id: 'm-draw',
        matchdayId: 'md-draw',
        roundNumber: 1,
        courtNumber: 1,
        teamAIds: ['maarten', 'joris'],
        teamBIds: ['bert', 'dirk'],
        teamARating: 43,
        teamBRating: 40,
        scoreA: 5,
        scoreB: 5,
        completed: true,
      },
    ],
    []
  );
  const selfCapDraw = calculateManagerMatchdayScore(
    { managerId: 'joris', pickedPlayerIds: ['maarten', 'joris'], captainId: 'joris' },
    drawScores
  );
  assert.equal(selfCapDraw.confidenceBoosterPoints, 0);
  assert.equal(selfCapDraw.total, 12 * 2 + 12);

  const evenRoundScores = calculateMatchdayPlayerScores(
    'md-even',
    [
      {
        id: 'm-e1',
        matchdayId: 'md-even',
        roundNumber: 1,
        courtNumber: 1,
        teamAIds: ['maarten', 'joris'],
        teamBIds: ['bert', 'dirk'],
        teamARating: 43,
        teamBRating: 40,
        scoreA: 6,
        scoreB: 4,
        completed: true,
      },
      {
        id: 'm-e2',
        matchdayId: 'md-even',
        roundNumber: 2,
        courtNumber: 1,
        teamAIds: ['maarten', 'joris'],
        teamBIds: ['bert', 'dirk'],
        teamARating: 43,
        teamBRating: 40,
        scoreA: 4,
        scoreB: 6,
        completed: true,
      },
    ],
    []
  );
  const selfCapEven = calculateManagerMatchdayScore(
    { managerId: 'joris', pickedPlayerIds: ['maarten', 'joris'], captainId: 'joris' },
    evenRoundScores
  );
  assert.equal(selfCapEven.confidenceBoosterPoints, 0);

  // Negatieve week mag bestWeek niet op 0 afkappen
  const negBoard = buildFantasyLeaderboard(
    [CORE_8[0], CORE_8[1], CORE_8[2]],
    [{ id: 'md-neg', date: '2026-12-16', label: 'Wo 16 dec', status: 'completed' }],
    [
      {
        id: 'm-neg',
        matchdayId: 'md-neg',
        roundNumber: 1,
        courtNumber: 1,
        teamAIds: ['maarten'],
        teamBIds: ['bert'],
        teamARating: 40,
        teamBRating: 30,
        scoreA: 0,
        scoreB: 6,
        completed: true,
      },
    ],
    [{ id: 'fp-neg', matchdayId: 'md-neg', managerId: 'maarten', pickedPlayerIds: ['maarten', 'tim'], captainId: 'maarten' }],
    [
      { id: 'aw-n1', matchdayId: 'md-neg', awardKey: 'netband', playerId: 'maarten' },
      { id: 'aw-n2', matchdayId: 'md-neg', awardKey: 'netband', playerId: 'maarten' },
    ]
  );
  const negRow = negBoard.find((r) => r.player.id === 'maarten');
  assert.ok(negRow && negRow.weeksPlayed === 1);
  assert.equal(negRow.totalPoints, -4);
  assert.equal(negRow.bestWeek, -4);
  assert.equal(negBoard.find((r) => r.player.id === 'bert').bestWeek, 0);

  // captainPickedCount negeert ongespeelde speeldagen
  const statsWithFuture = computePlayerStats(
    [CORE_8[0], CORE_8[1]],
    [],
    [{ id: 'fp-fut', matchdayId: 'md-fut', managerId: 'maarten', pickedPlayerIds: ['maarten', 'bert'], captainId: 'maarten' }],
    [],
    [{ id: 'md-fut', date: '2099-12-23', label: 'Wo 23 dec', status: 'open' }]
  );
  assert.equal(statsWithFuture.find((s) => s.player.id === 'maarten').captainPickedCount, 0);

  // Vroeg gesloten speeldag label
  const earlyLabel = getFantasyDeadlineLabel(
    { id: 'md-early', date: '2099-12-23', status: 'open' },
    new Date(2099, 11, 23, 19, 30, 0),
    [{ id: 'm-early', matchdayId: 'md-early', completed: true }]
  );
  assert.equal(earlyLabel, 'Gesloten (uitslagen ingevuld)');
});

test('Multi-set scores: onafgewerkte 2e set (6-4, 2-4 = gelijkspel), 3-setter & +3 ptn per gewonnen set', () => {
  // 1. Onafgewerkte 2e set: 6-4, 2-4 -> 8-8 games = gelijkspel, maar A heeft 1 afgewerkte set (+3)
  const unfinishedDraw = {
    id: 'ms1',
    matchdayId: 'md-ms',
    roundNumber: 1,
    courtNumber: 1,
    teamAIds: ['maarten', 'joris'],
    teamBIds: ['bert', 'dirk'],
    teamARating: 43,
    teamBRating: 40,
    sets: [{ a: 6, b: 4 }, { a: 2, b: 4 }],
    scoreA: 8,
    scoreB: 8,
    completed: true,
  };
  const ev1 = evaluateMatchScore(unfinishedDraw);
  assert.equal(ev1.isDraw, true);
  assert.equal(ev1.gamesA, 8);
  assert.equal(ev1.gamesB, 8);
  assert.equal(ev1.setsWonA, 1);
  assert.equal(ev1.setsWonB, 0);
  assert.equal(formatMatchScore(unfinishedDraw, ', '), '6–4, 2–4');

  const scores1 = calculateMatchdayPlayerScores('md-ms', [unfinishedDraw], []);
  // Maarten: 2 (gespeeld) + 5 (gelijkspel) + 3 (1 set) + 8 (games) = 18
  assert.equal(scores1.get('maarten').total, 18);
  // Bert: 2 (gespeeld) + 5 (gelijkspel) + 0 (sets) + 8 (games) = 15
  assert.equal(scores1.get('bert').total, 15);

  // 2. Onafgewerkte 2e set met gamesvoorsprong: 6-4, 3-2 -> 9-6 games = A wint
  const ev2 = evaluateMatchScore({ sets: [{ a: 6, b: 4 }, { a: 3, b: 2 }] });
  assert.equal(ev2.aWon, true);
  assert.equal(ev2.setsWonA, 1);
  assert.equal(ev2.setsWonB, 0);

  // 3. Volledige 3-setter: 6-4, 0-6, 6-4 -> A wint (2-1 sets, ondanks 12-14 games), B krijgt bagel + 1 set!
  const threeSetter = {
    id: 'ms3',
    matchdayId: 'md-ms3',
    roundNumber: 1,
    courtNumber: 1,
    teamAIds: ['maarten', 'joris'],
    teamBIds: ['bert', 'dirk'],
    teamARating: 43,
    teamBRating: 40,
    sets: [{ a: 6, b: 4 }, { a: 0, b: 6 }, { a: 6, b: 4 }],
    scoreA: 12,
    scoreB: 14,
    completed: true,
  };
  const ev3 = evaluateMatchScore(threeSetter);
  assert.equal(ev3.aWon, true);
  assert.equal(ev3.setsWonA, 2);
  assert.equal(ev3.setsWonB, 1);
  assert.equal(ev3.bagelsB, 1);

  const scores3 = calculateMatchdayPlayerScores('md-ms3', [threeSetter], []);
  // Maarten: 2 (gespeeld) + 10 (winst) + 6 (2 sets) + 12 (games) = 30
  assert.equal(scores3.get('maarten').total, 30);
  // Bert: 2 (gespeeld) + 3 (1 set) + 6 (bagel in set 2) + 14 (games) = 25
  assert.equal(scores3.get('bert').total, 25);

  // Stats tellen setsWon en setsLost mee
  const stats = computePlayerStats(DEFAULT_PLAYERS, [threeSetter], [], []);
  const stMaarten = stats.find((s) => s.player.id === 'maarten');
  const stBert = stats.find((s) => s.player.id === 'bert');
  assert.equal(stMaarten.setsWon, 2);
  assert.equal(stMaarten.setsLost, 1);
  assert.equal(stBert.setsWon, 1);
  assert.equal(stBert.setsLost, 2);
  assert.equal(stBert.bagelsGiven, 1);
});

test('Lokale datumhelpers, chronologische reeksen en gedeelde Hall of Fame titels', () => {
  assert.equal(formatLocalISO(new Date(2026, 0, 5, 0, 15, 0)), '2026-01-05');
  assert.equal(addDaysISO('2026-12-30', 7), '2027-01-06');
  assert.equal(cleanMatchdayLabel('Woensdag wo 16 dec'), 'Woensdag 16 dec');

  // Out-of-order matchday IDs ('md-10' is later op datum dan 'md-2', ondanks alfabetische sorteervolgorde)
  const matchdays = [
    { id: 'md-10', date: '2026-12-16', label: 'Woensdag 16 dec' },
    { id: 'md-2', date: '2026-12-09', label: 'Woensdag 9 dec' },
  ];
  const matches = [
    {
      id: 'm-new',
      matchdayId: 'md-10',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'dirk'],
      teamARating: 43,
      teamBRating: 40,
      sets: [{ a: 6, b: 4 }],
      completed: true,
    },
    {
      id: 'm-old',
      matchdayId: 'md-2',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'dirk'],
      teamARating: 43,
      teamBRating: 40,
      sets: [{ a: 3, b: 6 }],
      completed: true,
    },
  ];

  const stats = computePlayerStats(DEFAULT_PLAYERS, matches, [], [], matchdays);
  const maarten = stats.find((s) => s.player.id === 'maarten');
  // Chronologisch: eerst verloren (md-2), daarna gewonnen (md-10) -> huidige reeks moet +1 zijn!
  assert.equal(maarten.currentStreak, 1);

  // Gedeelde Hall of Fame titel bij gelijk aantal bagels/awards
  const awards = [
    { id: 'a1', matchdayId: 'md-10', awardKey: 'derde_helft', playerId: 'maarten' },
    { id: 'a2', matchdayId: 'md-10', awardKey: 'derde_helft', playerId: 'bert' },
  ];
  const statsWithTie = computePlayerStats(DEFAULT_PLAYERS, matches, [], awards, matchdays);
  const highlights = computeFunnyHighlights(statsWithTie);
  const thirdHalf = highlights.find((h) => h.title === 'Derde Helft Kampioen');
  assert.match(thirdHalf.winner, /gedeeld/);
  assert.match(thirdHalf.winner, /Maarten/);
  assert.match(thirdHalf.winner, /Bert/);
});

test('WhatsApp deeltekst bevat directe applink & deterministic PRNG voor shuffler', () => {
  const md = { id: 'md1', date: '2026-12-16', label: 'Woensdag 16 dec', status: 'open' };
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const drawn = shuffleBalancedMatches(CORE_8, [], rng);
  const dayMatches = drawn.courts.map((c, i) => ({
    id: `m-${i}`,
    matchdayId: 'md1',
    roundNumber: 1,
    courtNumber: c.courtNumber,
    teamAIds: c.teamA.map((p) => p.id),
    teamBIds: c.teamB.map((p) => p.id),
    teamARating: c.teamARating,
    teamBRating: c.teamBRating,
    completed: false,
  }));

  const drawText = formatDrawForWhatsApp(md, dayMatches, PLAYERS_MAP);
  assert.ok(drawText.includes(CONFIG.APP_URL), 'Draw share tekst moet APP_URL bevatten');
  const recapText = formatRecapForWhatsApp(md, dayMatches, [], [], PLAYERS_MAP);
  assert.ok(recapText.includes(CONFIG.APP_URL), 'Recap share tekst moet APP_URL bevatten');
});

test('Shuffler sorteert recente wedstrijden chronologisch op speeldagdatum vóór slice(-24)', () => {
  // Maak 24 oude wedstrijden van maart (rond dezelfde teams) + 2 zeer recente van december
  const matchdays = [
    { id: 'md-old', date: '2026-03-04', label: 'Woensdag 4 mrt' },
    { id: 'md-new', date: '2026-12-16', label: 'Woensdag 16 dec' },
  ];
  const recentMatches = [];
  // Zet de NIEUWSTE wedstrijden bewust VOORAAN (zoals wanneer DB ze op round_number sorteert)
  recentMatches.push({
    id: 'm-new-1',
    matchdayId: 'md-new',
    roundNumber: 1,
    courtNumber: 1,
    teamAIds: ['maarten', 'joris'],
    teamBIds: ['bert', 'dirk'],
  });
  recentMatches.push({
    id: 'm-new-2',
    matchdayId: 'md-new',
    roundNumber: 1,
    courtNumber: 2,
    teamAIds: ['tim', 'tom'],
    teamBIds: ['bjorn', 'berty'],
  });
  for (let i = 0; i < 24; i++) {
    recentMatches.push({
      id: `m-old-${i}`,
      matchdayId: 'md-old',
      roundNumber: 1 + (i % 2),
      courtNumber: 1 + (i % 2),
      teamAIds: ['maarten', 'tom'],
      teamBIds: ['bert', 'bjorn'],
    });
  }

  let seed = 7;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const drawn = shuffleBalancedMatches(CORE_8, recentMatches, rng, matchdays);
  const pairs = drawn.courts.flatMap((c) => [
    c.teamA.map((p) => p.id).sort().join('|'),
    c.teamB.map((p) => p.id).sort().join('|'),
  ]);
  // Recente duo's van md-new moeten zwaar ontmoedigd worden ondanks dat ze vooraan in de array stonden
  assert.equal(pairs.includes('joris|maarten'), false, 'Recent duo maarten+joris mag niet direct herhaald worden');
  assert.equal(pairs.includes('bert|dirk'), false, 'Recent duo bert+dirk mag niet direct herhaald worden');
});

test('Stats: bestPartner geeft voorrang aan >= 2 matchen & Kapiteinsvloek kijkt naar speeldag-saldo', () => {
  const matchdays = [
    { id: 'md-1', date: '2026-12-02', label: 'Woensdag 2 dec' },
    { id: 'md-2', date: '2026-12-09', label: 'Woensdag 9 dec' },
    { id: 'md-3', date: '2026-12-16', label: 'Woensdag 16 dec' },
  ];
  const matches = [
    // Maarten + Joris: 1/1 (100%)
    { id: 'm1', matchdayId: 'md-1', roundNumber: 1, courtNumber: 1, teamAIds: ['maarten', 'joris'], teamBIds: ['bert', 'dirk'], teamARating: 43, teamBRating: 40, sets: [{ a: 6, b: 4 }], completed: true },
    // Maarten + Tom: 2/2 (100%) of 2/3 (67%) -> >=2 matchen wint van losse 1/1
    { id: 'm2', matchdayId: 'md-2', roundNumber: 1, courtNumber: 1, teamAIds: ['maarten', 'tom'], teamBIds: ['bert', 'dirk'], teamARating: 45, teamBRating: 40, sets: [{ a: 6, b: 3 }], completed: true },
    { id: 'm3', matchdayId: 'md-2', roundNumber: 2, courtNumber: 1, teamAIds: ['maarten', 'tom'], teamBIds: ['bert', 'dirk'], teamARating: 45, teamBRating: 40, sets: [{ a: 4, b: 6 }], completed: true },
    // Maarten wint R1 en verliest R2 op md-2 -> saldo 1W/1V = NIET vervloekt!
    // Op md-3 verliest Maarten beide -> saldo 0W/1V = WEL vervloekt!
    { id: 'm4', matchdayId: 'md-3', roundNumber: 1, courtNumber: 1, teamAIds: ['maarten', 'tom'], teamBIds: ['bert', 'dirk'], teamARating: 45, teamBRating: 40, sets: [{ a: 3, b: 6 }], completed: true },
  ];
  const picks = [
    { id: 'p1', matchdayId: 'md-2', managerId: 'berty', pickedPlayerIds: ['maarten', 'tom'], captainId: 'maarten', totalCost: 45 },
    { id: 'p2', matchdayId: 'md-3', managerId: 'berty', pickedPlayerIds: ['maarten', 'tom'], captainId: 'maarten', totalCost: 45 },
  ];
  const stats = computePlayerStats(DEFAULT_PLAYERS, matches, picks, [], matchdays);
  const maarten = stats.find((s) => s.player.id === 'maarten');
  assert.equal(maarten.bestPartner.player.id, 'tom', 'Partner met >=2 matchen moet voorrang krijgen op enkele 1/1');
  assert.equal(maarten.captainCurseCount, 1, 'Alleen speeldagen met meer verlies dan winst tellen als Kapiteinsvloek');
});

test('Datumlabel gebruikt echte weekdag & savePushSubscription weigert niet-HTTPS endpoints', async () => {
  assert.equal(formatMatchdayLabel('2026-12-16'), 'Woensdag 16 dec');
  assert.match(formatMatchdayLabel('2026-12-18'), /^Vrijdag /);

  await assert.rejects(
    () => store.savePushSubscription('berty', { endpoint: 'http://insecure.example/push', keys: {} }),
    /HTTPS/
  );
});

test('Lokale auth-lifecycle: loadPlayersPublic, getAuthenticatedPlayerId & signOut', async () => {
  const prevUrl = CONFIG.SUPABASE_URL;
  CONFIG.SUPABASE_URL = '';
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };

  try {
    assert.equal(await store.getAuthenticatedPlayerId(), null);
    const pub = await store.loadPlayersPublic();
    assert.equal(pub.mode, 'local');
    assert.ok(pub.players.length >= 9);

    await store.setPlayerPin(pub, 'berty', '2468');
    assert.equal(await store.verifyPlayerPin(pub, 'berty', '0000'), false);
    assert.equal(await store.verifyPlayerPin(pub, 'berty', '2468'), true);

    globalThis.localStorage.setItem('tennis_woensdag_session_v2', 'berty');
    assert.equal(await store.getAuthenticatedPlayerId(), 'berty');
    await store.signOut();
    assert.equal(await store.getAuthenticatedPlayerId(), null);
  } finally {
    CONFIG.SUPABASE_URL = prevUrl;
  }
});

test('Stats: opponentStats, bestOpponent, nemesis, recentMatches & head-to-head', () => {
  const matchdays = [
    { id: 'md-a', date: '2026-12-02', label: 'Woensdag 2 dec' },
    { id: 'md-b', date: '2026-12-09', label: 'Woensdag 9 dec' },
    { id: 'md-c', date: '2026-12-16', label: 'Woensdag 16 dec' },
  ];
  const matches = [
    {
      id: 'm1',
      matchdayId: 'md-a',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'dirk'],
      teamARating: 43,
      teamBRating: 40,
      sets: [{ a: 6, b: 2 }],
      completed: true,
    },
    {
      id: 'm2',
      matchdayId: 'md-b',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['maarten', 'joris'],
      teamBIds: ['bert', 'tom'],
      teamARating: 43,
      teamBRating: 35,
      sets: [{ a: 6, b: 4 }],
      completed: true,
    },
    {
      id: 'm3',
      matchdayId: 'md-c',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['tim', 'dirk'],
      teamBIds: ['maarten', 'tom'],
      teamARating: 35,
      teamBRating: 45,
      sets: [{ a: 6, b: 3 }],
      completed: true,
    },
  ];

  const stats = computePlayerStats(DEFAULT_PLAYERS, matches, [], [], matchdays);
  const maarten = stats.find((s) => s.player.id === 'maarten');
  const bert = stats.find((s) => s.player.id === 'bert');

  // Maarten won 2x tegen Bert (en 1x tegen Dirk/Tom) -> Bert is favoriete tegenstander
  assert.equal(maarten.bestOpponent.player.id, 'bert');
  assert.equal(maarten.bestOpponent.wins, 2);
  // Maarten verloor 1x van Tim (0-1) en 1x van Dirk (1-1) -> Tim heeft lagere win% (0% < 50%) = Angstgegner
  assert.equal(maarten.nemesis.player.id, 'tim');
  assert.equal(maarten.nemesis.losses, 1);
  // Recent matches nieuwste eerst
  assert.equal(maarten.recentMatches.length, 3);
  assert.equal(maarten.recentMatches[0].matchId, 'm3');
  assert.equal(maarten.recentMatches[0].outcome, 'V');
  assert.equal(maarten.recentMatches[2].matchId, 'm1');
  assert.equal(maarten.recentMatches[2].outcome, 'W');

  // Head-to-head vanuit Bert naar Maarten
  const h2h = getHeadToHeadSummary(bert, 'maarten');
  assert.equal(h2h.together, null);
  assert.equal(h2h.against.played, 2);
  assert.equal(h2h.against.wins, 0);
  assert.equal(h2h.against.losses, 2);
  assert.equal(getHeadToHeadSummary(bert, 'bert'), null);
});

test('Kalenderhelpers & Fantasy deadline werken voor elke weekdag', () => {
  assert.deepEqual(parseISODate('2026-12-19'), { year: 2026, month: 11, day: 19 });
  assert.equal(parseISODate('2026-02-30'), null);
  assert.equal(parseISODate('geen-datum'), null);
  assert.match(formatDutchMonthYear(2026, 11), /^December 2026$/i);
  assert.match(formatDutchShortWeekday('2026-12-19'), /^za/i);

  // December 2026 start op dinsdag (1 dec) -> maandag 30 nov als eerste cel
  const cells = buildCalendarMonthCells(2026, 11);
  assert.equal(cells.length % 7, 0);
  assert.equal(cells[0].iso, '2026-11-30');
  assert.equal(cells[0].inMonth, false);
  assert.equal(cells[1].iso, '2026-12-01');
  assert.equal(cells[1].inMonth, true);
  assert.equal(cells.filter((c) => c.inMonth).length, 31);

  // Deadline op een zaterdag mag niet hardcoded "wo" tonen
  const satMd = { id: 'md-sat', date: '2026-12-19', status: 'open' };
  const openLabel = getFantasyDeadlineLabel(satMd, new Date(2026, 11, 15, 12, 0, 0), []);
  assert.match(openLabel, /^Sluit za 19 dec om 20:00$/);
  const closedLabel = getFantasyDeadlineLabel(satMd, new Date(2026, 11, 19, 21, 0, 0), []);
  assert.match(closedLabel, /^Gesloten \(za 19 dec om 20:00\)$/);
});

test('Losse enkels: opslaan/verwijderen, blokkeren gastverwijdering, buiten Fantasy & wel in Stats', async () => {
  const prevUrl = CONFIG.SUPABASE_URL;
  CONFIG.SUPABASE_URL = '';
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };

  try {
    const state = createSeedState();
    const saved = await store.saveCasualMatch(state, {
      playedAt: '2026-12-20',
      playerAId: 'maarten',
      playerBId: 'katleen',
      sets: [{ a: 6, b: 3 }, { a: 4, b: 6 }, { a: 6, b: 2 }],
      createdBy: 'maarten',
    });
    assert.equal(state.casualMatches.length, 1);
    assert.equal(saved.scoreA, 16);
    assert.equal(saved.scoreB, 11);

    // Twee dezelfde spelers weigeren
    await assert.rejects(
      () => store.saveCasualMatch(state, { playedAt: '2026-12-20', playerAId: 'maarten', playerBId: 'maarten', sets: [{ a: 6, b: 0 }] }),
      /verschillende spelers/
    );

    // Gast met gespeelde losse enkel mag niet verwijderd worden
    await assert.rejects(
      () => store.deleteGuestPlayer(state, 'katleen'),
      /al wedstrijden gespeeld/
    );

    // Helpers herkennen enkel vs dubbel en Fantasy negeert casualMatches
    const allStatsMatches = getAllStatsMatches(state);
    assert.equal(allStatsMatches.length, 1);
    assert.equal(isSinglesMatch(allStatsMatches[0]), true);
    assert.equal(isDoublesMatch(allStatsMatches[0]), false);
    const fantasyClosed = isFantasyClosed(state.matchdays[0], new Date(2026, 11, 1, 12, 0, 0), state.matches);
    assert.equal(fantasyClosed, false);

    // Stats nemen losse enkel mee met isCasual/isSingles zonder partnerStats
    const stats = computePlayerStats(state.players, allStatsMatches, [], [], state.matchdays);
    const maarten = stats.find((s) => s.player.id === 'maarten');
    assert.equal(maarten.played, 1);
    assert.equal(maarten.wins, 1);
    assert.equal(maarten.setsWon, 2);
    assert.equal(maarten.setsLost, 1);
    assert.equal(maarten.bestPartner, null);
    assert.equal(maarten.recentMatches[0].isCasual, true);
    assert.equal(maarten.recentMatches[0].isSingles, true);

    // Verwijderen werkt netjes
    await store.deleteCasualMatch(state, saved.id);
    assert.equal(state.casualMatches.length, 0);

    // Wedstrijd tussen twee vaste spelers vereist bevestiging door de tegenstander
    const regularIds = state.players.filter((p) => !p.isReplacement).slice(0, 2).map((p) => p.id);
    const pendingMatch = await store.saveCasualMatch(state, {
      playedAt: '2026-12-21',
      playerAId: regularIds[0],
      playerBId: regularIds[1],
      sets: [{ a: 6, b: 4 }],
      createdBy: regularIds[0],
    });
    assert.equal(pendingMatch.confirmationStatus, 'pending');
    // Telt nog niet mee in Stats zolang niet bevestigd
    assert.equal(getAllStatsMatches(state).length, 0);
    // Indiener mag niet zelf bevestigen
    await assert.rejects(
      () => store.confirmCasualMatch(state, pendingMatch.id, regularIds[0]),
      /eigen ingegeven score/
    );
    // Tegenstander bevestigt -> telt nu wel mee in Stats
    await store.confirmCasualMatch(state, pendingMatch.id, regularIds[1]);
    assert.equal(state.casualMatches[0].confirmationStatus, 'confirmed');
    assert.equal(getAllStatsMatches(state).length, 1);
  } finally {
    CONFIG.SUPABASE_URL = prevUrl;
  }
});

test('Fantasy aanwezigheidsbonus geeft vaste manager-boost aan aanwezige spelers', () => {
  const bonus = FANTASY_RULES.ATTENDANCE_BONUS;
  assert.ok(bonus > 0, 'ATTENDANCE_BONUS moet positief zijn');

  const md = {
    id: 'md-att',
    date: '2026-12-23',
    label: 'Woensdag 23 dec',
    status: 'completed',
    attendingPlayerIds: ['maarten', 'bert'],
  };
  const matches = [
    {
      id: 'm-att-1',
      matchdayId: 'md-att',
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: ['maarten'],
      teamBIds: ['bert'],
      teamARating: 40,
      teamBRating: 30,
      scoreA: 6,
      scoreB: 4,
      completed: true,
    },
  ];
  const scores = calculateMatchdayPlayerScores('md-att', matches, []);

  // Aanwezige manager krijgt +ATTENDANCE_BONUS bovenop zijn ploegscore (ook al kiest hij zichzelf niet)
  const presentPick = {
    matchdayId: 'md-att',
    managerId: 'bert',
    pickedPlayerIds: ['maarten', 'joris'],
    captainId: 'maarten',
  };
  const presentScore = calculateManagerMatchdayScore(presentPick, scores, md);
  assert.equal(presentScore.attendanceBonusPoints, bonus);
  assert.equal(presentScore.total, 21 * 2 + bonus);

  // Afwezige manager met exact dezelfde ploeg krijgt geen aanwezigheidsbonus
  const absentPick = {
    matchdayId: 'md-att',
    managerId: 'berty',
    pickedPlayerIds: ['maarten', 'joris'],
    captainId: 'maarten',
  };
  const absentScore = calculateManagerMatchdayScore(absentPick, scores, md);
  assert.equal(absentScore.attendanceBonusPoints, 0);
  assert.equal(absentScore.total, 21 * 2);

  // Zonder speeldag-object (backwards compatible) -> 0 bonus
  assert.equal(calculateManagerMatchdayScore(presentPick, scores).attendanceBonusPoints, 0);

  // Leaderboard telt de aanwezigheidsbonus mee in totalPoints, bestWeek & lastWeekPoints
  const board = buildFantasyLeaderboard(DEFAULT_PLAYERS, [md], matches, [presentPick, absentPick], []);
  const bertRow = board.find((r) => r.player.id === 'bert');
  const bertyRow = board.find((r) => r.player.id === 'berty');
  assert.equal(bertRow.totalPoints - bertyRow.totalPoints, bonus);
  assert.equal(bertRow.bestWeek, 21 * 2 + bonus);
  assert.equal(bertRow.lastWeekPoints, 21 * 2 + bonus);

  // Negatieve week + aanwezigheidsbonus telt gewoon op (geen vermenigvuldigingsprobleem)
  const negScores = calculateMatchdayPlayerScores('md-att', [], [
    { id: 'aw-neg', matchdayId: 'md-att', awardKey: 'netband', playerId: 'maarten' },
  ]);
  const negPresent = calculateManagerMatchdayScore(
    { managerId: 'bert', pickedPlayerIds: ['maarten', 'joris'], captainId: 'maarten' },
    negScores,
    md
  );
  assert.equal(negPresent.attendanceBonusPoints, bonus);
  assert.equal(negPresent.total, -4 + bonus);

  // Aanwezige speler die geen Fantasy-ploeg indiende krijgt geen automatische Fantasy-week
  const maartenRow = board.find((r) => r.player.id === 'maarten');
  assert.equal(maartenRow.weeksPlayed, 0);
  assert.equal(maartenRow.totalPoints, 0);

  // WhatsApp lotingstekst vermeldt de aanwezigheidsbonus
  const drawText = formatDrawForWhatsApp(md, matches, PLAYERS_MAP);
  assert.match(drawText, new RegExp(`\\+${bonus} pt`));
});

test('Dynamisch Fantasy-budget (~53% van effectieve loting/aanwezigen) & lotingscheck', () => {
  const katleen = DEFAULT_PLAYERS.find((p) => p.id === 'katleen');
  const stef = DEFAULT_PLAYERS.find((p) => p.id === 'stef');

  // Core 8 (123 ptn) blijft exact 65
  assert.equal(getFantasyBudget({ attendingPlayerIds: CORE_8.map((p) => p.id) }, DEFAULT_PLAYERS), 65);
  // Geen aanwezigen -> fallback 65
  assert.equal(getFantasyBudget({ attendingPlayerIds: [] }, DEFAULT_PLAYERS), 65);
  // Katleen voor Maarten (pool 138) -> 75
  const katForMaarten = [...CORE_8.filter((p) => p.id !== 'maarten'), katleen].map((p) => p.id);
  assert.equal(getFantasyBudget({ attendingPlayerIds: katForMaarten }, DEFAULT_PLAYERS), 75);
  // Katleen voor Joris (pool 175) -> 95
  const katForJoris = [...CORE_8.filter((p) => p.id !== 'joris'), katleen].map((p) => p.id);
  assert.equal(getFantasyBudget({ attendingPlayerIds: katForJoris }, DEFAULT_PLAYERS), 95);
  // Stef voor Joris (pool 155) -> 80
  const stefForJoris = [...CORE_8.filter((p) => p.id !== 'joris'), stef].map((p) => p.id);
  assert.equal(getFantasyBudget({ attendingPlayerIds: stefForJoris }, DEFAULT_PLAYERS), 80);
  // Katleen + Stef voor Tom & Joris (pool 205) -> 110
  const bothGuests = [...CORE_8.filter((p) => !['tom', 'joris'].includes(p.id)), katleen, stef].map((p) => p.id);
  assert.equal(getFantasyBudget({ attendingPlayerIds: bothGuests }, DEFAULT_PLAYERS), 110);
  // Dubbele IDs worden ontdubbeld
  assert.equal(getFantasyBudget({ attendingPlayerIds: [...CORE_8.map((p) => p.id), 'maarten'] }, DEFAULT_PLAYERS), 65);

  // Als er een effectieve loting is, wordt het budget op de gelote spelers gebaseerd
  const draftMatches = [
    { matchdayId: 'md-draft', teamAIds: ['katleen', 'tom'], teamBIds: ['bjorn', 'joris'], completed: false },
    { matchdayId: 'md-draft', teamAIds: ['maarten', 'bert'], teamBIds: ['tim', 'dirk'], completed: false },
  ];
  assert.equal(hasFantasyDraft({ id: 'md-draft' }, []), false);
  assert.equal(hasFantasyDraft({ id: 'md-draft' }, draftMatches), true);
  // Gelote pool: katleen(55)+tom(5)+bjorn(5)+joris(3)+maarten(40)+bert(30)+tim(25)+dirk(10) = 173 -> 173*0.53 = 91.69 -> 90
  assert.equal(getFantasyBudget({ id: 'md-draft', attendingPlayerIds: [] }, DEFAULT_PLAYERS, draftMatches), 90);

  // Validatie accepteert Katleen + 3 goedkoopste (68 ptn) bij budget 75, weigert bij 65
  assert.equal(validateFantasyPick(['katleen', 'tom', 'bjorn', 'joris'], 'katleen', PLAYERS_MAP, 65).valid, false);
  assert.equal(validateFantasyPick(['katleen', 'tom', 'bjorn', 'joris'], 'katleen', PLAYERS_MAP, 75).valid, true);
});
