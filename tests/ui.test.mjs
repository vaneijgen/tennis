import test from 'node:test';
import assert from 'node:assert/strict';

import {
  cssAttrEscape,
  escapeHtml,
  getCurrentMatchdayId,
  getMatchdaySummary,
  initials,
  isHomeFabVisible,
  safeHexColor,
  safeTennisStatsId,
} from '../js/ui/utils.js';
import {
  renderCompetitieTab,
  renderFantasyTab,
  renderInterclubTab,
  renderLoginScreen,
  renderStandTab,
  renderStatsTab,
  renderWoensdagTab,
} from '../js/ui/views.js';
import { renderModal, renderSetEditor } from '../js/ui/modals.js';
import { applyRouteToUi, formatRouteHash, parseRouteHash } from '../js/ui/router.js';
import { shouldDismissOnSwipe } from '../js/ui/swipeClose.js';

function makeHostileUi() {
  const evilName = `<img src=x onerror="alert(1)">`;
  const evilId = `p" onclick="evil()`;
  const evilColor = `#000"><script>evil()</script>`;
  const evilTsId = `123" onmouseover="evil()`;
  const evilNote = `<svg onload=alert(2)>`;

  const players = [
    {
      id: evilId,
      name: evilName,
      shortName: evilName,
      points: 30,
      tennisstatsId: evilTsId,
      isReplacement: false,
      isAdmin: true,
      hasPin: true,
      avatarColor: evilColor,
    },
    {
      id: 'safe-1',
      name: 'Bert Croimans',
      shortName: 'Bert',
      points: 20,
      tennisstatsId: '1026569',
      isReplacement: true,
      isAdmin: false,
      hasPin: false,
      avatarColor: '#C85A2D',
    },
  ];
  const matchdays = [
    {
      id: `md" data-x="1`,
      date: '2026-12-23',
      label: `Woensdag 23 dec <script>x</script>`,
      status: 'open',
      attendingPlayerIds: [evilId, 'safe-1'],
      rsvp: { [evilId]: 'yes', 'safe-1': 'yes' },
    },
  ];
  const matches = [
    {
      id: `m" onclick="bad()`,
      matchdayId: matchdays[0].id,
      roundNumber: 1,
      courtNumber: 1,
      teamAIds: [evilId],
      teamBIds: ['safe-1'],
      teamARating: 30,
      teamBRating: 20,
      scoreA: 6,
      scoreB: 4,
      sets: [{ a: 6, b: 4 }],
      completed: true,
    },
  ];
  const awards = [
    {
      id: `aw" onclick="bad()`,
      matchdayId: matchdays[0].id,
      awardKey: 'derde_helft',
      playerId: evilId,
      awardedBy: evilId,
      note: evilNote,
    },
  ];
  const fantasyPicks = [
    {
      id: 'fp-1',
      matchdayId: matchdays[0].id,
      managerId: evilId,
      pickedPlayerIds: [evilId, 'safe-1'],
      captainId: evilId,
      totalCost: 50,
    },
  ];

  return {
    state: {
      mode: 'supabase',
      lastSyncedAt: '2026-12-19T09:00:00Z',
      players,
      matchdays,
      matches,
      fantasyPicks,
      awards,
    },
    currentUserId: evilId,
    activeTab: 'woensdag',
    fantasySubTab: 'ploeg',
    competitieSubTab: 'tennis',
    statsSubTab: 'hof',
    selectedMatchdayId: matchdays[0].id,
    pinPlayerId: null,
    pinBuffer: '',
    pinSetupFirst: null,
    pinError: `<script>pin</script>`,
    pinLockedUntil: 0,
    swapRoundNumber: 1,
    swapFirstPlayerId: evilId,
    draftPickedIds: [evilId, 'safe-1'],
    draftCaptainId: evilId,
    draftMatchdayId: matchdays[0].id,
    pushSubscribed: true,
    modal: null,
  };
}

function assertNoUnescapedInjection(html, label) {
  assert.equal(html.includes('<img src=x'), false, `${label}: raw <img> injected`);
  assert.equal(html.includes('<script>'), false, `${label}: raw <script> injected`);
  assert.equal(html.includes('<svg onload='), false, `${label}: raw <svg onload> injected`);
  assert.equal(html.includes('onclick="evil()'), false, `${label}: unescaped onclick attr`);
  assert.equal(html.includes('onclick="bad()'), false, `${label}: unescaped onclick attr`);
  assert.equal(html.includes('onmouseover="evil()'), false, `${label}: unescaped onmouseover attr`);
}

test('UI utils: escapeHtml, initials, safeHexColor, safeTennisStatsId & cssAttrEscape', () => {
  assert.equal(escapeHtml(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  assert.equal(initials('<script> <img'), '&lt;&lt;');
  assert.equal(safeHexColor('#0F4C3A'), '#0F4C3A');
  assert.equal(safeHexColor('#000"><script>'), '#0F4C3A');
  assert.equal(safeTennisStatsId('1209805'), '1209805');
  assert.equal(safeTennisStatsId('123" evil'), '');
  assert.equal(cssAttrEscape('a"b\\c').includes('\\"'), true);
});

test('Alle views escapen vijandige speler-/datum-/award-invoer (XSS & attribute injection)', () => {
  const ui = makeHostileUi();

  const loginHtml = renderLoginScreen(ui);
  assertNoUnescapedInjection(loginHtml, 'Login grid');
  assert.match(loginHtml, /<h1 class="login-title">DE BEEKERS<\/h1>/);
  assert.match(loginHtml, /id="btn-toggle-login-guests"[^>]*aria-expanded="false"/);
  assert.match(loginHtml, />Gast</);
  assert.equal(loginHtml.includes('id="login-guests-panel"'), false);
  assert.equal(loginHtml.includes('Bert Croimans'), false);

  const loginGuestsOpenHtml = renderLoginScreen({ ...ui, loginGuestsOpen: true });
  assertNoUnescapedInjection(loginGuestsOpenHtml, 'Login grid (guests open)');
  assert.match(loginGuestsOpenHtml, /id="btn-toggle-login-guests"[^>]*aria-expanded="true"/);
  assert.match(loginGuestsOpenHtml, /id="login-guests-panel"/);
  assert.match(loginGuestsOpenHtml, /Bert Croimans/);
  assertNoUnescapedInjection(renderLoginScreen({ ...ui, pinPlayerId: ui.currentUserId }), 'PIN screen');
  const woensdagHtml = renderWoensdagTab(ui);
  assertNoUnescapedInjection(woensdagHtml, 'Woensdag tab');
  assert.match(woensdagHtml, /id="btn-open-matchday-picker"/);
  assert.match(woensdagHtml, /aria-haspopup="dialog"/);
  // Date selector shows only the date and greys out icon + date for closed/completed dates
  assert.equal(woensdagHtml.includes('matchday-trigger-meta'), false);
  assert.match(woensdagHtml, /class="matchday-trigger-icon is-closed"/);
  assert.match(woensdagHtml, /class="matchday-trigger-title is-closed"/);
  assert.match(woensdagHtml, /id="btn-new-matchday"/);
  assert.match(woensdagHtml, /Nieuwe speeldag/);
  assert.equal(woensdagHtml.includes('+ Woensdag'), false);
  // Wanneer de loting al gedaan is, klappen Jouw deelname en Aanwezigheid standaard in
  assert.match(woensdagHtml, /id="btn-toggle-presence-details"/);
  assert.match(woensdagHtml, /aria-expanded="false"/);
  assert.equal(woensdagHtml.includes('id="presence-details-panel"'), false);
  assert.match(woensdagHtml, /Compleet/);
  assert.match(woensdagHtml, /class="court-vs-btn"/);
  assert.match(woensdagHtml, /class="court-arena">Philippe-Chatrier<\/div>/);
  assert.match(woensdagHtml, /aria-label="Delta 10">Δ 10</);
  assert.match(woensdagHtml, /class="court-player-name"/);
  assert.equal(woensdagHtml.includes('court-team-total'), false);
  assert.equal(/Duo [AB]|Speler [AB]/.test(woensdagHtml), false);
  assert.equal(woensdagHtml.includes('Topbalans'), false);

  // Buiten wisselmodus zijn spelersnamen op courts aanklikbaar voor profiel
  const woensdagNoSwapHtml = renderWoensdagTab({ ...ui, swapRoundNumber: null, swapFirstPlayerId: null });
  assert.match(woensdagNoSwapHtml, /class="court-player-row court-player-link"/);

  const woensdagExpandedHtml = renderWoensdagTab({
    ...ui,
    expandedPresenceMatchdayId: ui.selectedMatchdayId,
  });
  assertNoUnescapedInjection(woensdagExpandedHtml, 'Woensdag tab (expanded)');
  assert.match(woensdagExpandedHtml, /aria-expanded="true"/);
  assert.match(woensdagExpandedHtml, /class="attendance-summary"/);
  assert.match(woensdagExpandedHtml, /id="btn-open-guest-modal"/);
  assert.equal(woensdagExpandedHtml.includes('attendance-grid'), false);

  const fantasyHtml = renderFantasyTab(ui);
  assertNoUnescapedInjection(fantasyHtml, 'Fantasy tab');
  assert.match(fantasyHtml, /<h2 class="subnav-title">Fantasy<\/h2>/);
  assert.match(fantasyHtml, /id="subtab-fantasy-ploeg"[^>]*aria-selected="true"/);
  assert.match(fantasyHtml, /id="subtab-fantasy-ploegen"[^>]*aria-selected="false"/);
  assert.match(fantasyHtml, /id="subtab-fantasy-klassement"[^>]*aria-selected="false"/);
  assert.match(fantasyHtml, /id="btn-open-matchday-picker"/);
  assert.match(fantasyHtml, /Jouw Fantasy Ploeg/);
  assert.equal(fantasyHtml.includes('rules-full-grid'), false);
  assert.equal(fantasyHtml.includes('Fantasy Klassement'), false);

  const fantasyPloegenHtml = renderFantasyTab({ ...ui, fantasySubTab: 'ploegen' });
  assertNoUnescapedInjection(fantasyPloegenHtml, 'Fantasy ploegen');
  assert.match(fantasyPloegenHtml, /id="subtab-fantasy-ploegen"[^>]*aria-selected="true"[\s\S]*?Punten/);
  assert.match(fantasyPloegenHtml, /Punten & ploegen \(1\)/);
  assert.equal(fantasyPloegenHtml.includes('Jouw Fantasy Ploeg'), false);
  assert.equal(fantasyPloegenHtml.includes('fantasy-sticky-bar'), false);

  const fantasyKlassementHtml = renderFantasyTab({ ...ui, fantasySubTab: 'klassement' });
  assertNoUnescapedInjection(fantasyKlassementHtml, 'Fantasy klassement');
  assert.match(fantasyKlassementHtml, /id="subtab-fantasy-klassement"[^>]*aria-selected="true"/);
  assert.match(fantasyKlassementHtml, /<div class="section-label">Managerstand<\/div>/);
  assert.match(fantasyKlassementHtml, /Fantasy Klassement/);
  assert.match(fantasyKlassementHtml, />Wk</);
  assert.equal(fantasyKlassementHtml.includes('Jouw Fantasy Ploeg'), false);
  assert.equal(fantasyKlassementHtml.includes('btn-open-matchday-picker'), false);
  assert.equal(fantasyKlassementHtml.includes('fantasy-sticky-bar'), false);

  // Fantasy open state (met loting) shows sticky save bar on Ploeg & hides non-attending players behind toggle
  const openDraftMatch = {
    ...ui.state.matches[0],
    completed: false,
  };
  const fantasyOpenHtml = renderFantasyTab({
    ...ui,
    fantasySubTab: 'ploeg',
    state: {
      ...ui.state,
      players: [
        ...ui.state.players,
        { id: 'absent-1', name: 'Afwezige Speler', shortName: 'Afwezig', points: 15, isReplacement: false, avatarColor: '#5A6962' },
      ],
      matchdays: [{ ...ui.state.matchdays[0], date: '2099-12-23', status: 'open', rsvp: { ...ui.state.matchdays[0].rsvp, 'absent-1': 'no' } }],
      matches: [openDraftMatch],
    },
    draftPickedIds: [],
    draftCaptainId: null,
  });
  assert.match(fantasyOpenHtml, /class="matchday-trigger-icon is-open"/);
  assert.match(fantasyOpenHtml, /class="matchday-trigger-title is-open"/);

  // Niet-opgeslagen wijziging indicator wanneer draft afwijkt van opgeslagen ploeg
  const fantasyDirtyHtml = renderFantasyTab({
    ...ui,
    fantasySubTab: 'ploeg',
    state: {
      ...ui.state,
      matchdays: [{ ...ui.state.matchdays[0], date: '2099-12-23', status: 'open', rsvp: { ...ui.state.matchdays[0].rsvp, 'absent-1': 'no' } }],
      matches: [openDraftMatch],
      fantasyPicks: [
        {
          id: 'fp-saved',
          matchdayId: ui.state.matchdays[0].id,
          managerId: ui.currentUserId,
          pickedPlayerIds: ['safe-1', ui.currentUserId],
          captainId: 'safe-1',
          totalCost: 20,
        },
      ],
    },
    draftPickedIds: ['safe-1', ui.currentUserId],
    draftCaptainId: ui.currentUserId,
  });
  assert.match(fantasyDirtyHtml, /Niet opgeslagen/);
  assert.match(fantasyDirtyHtml, /Wijzigingen nog niet opgeslagen/);
  assert.equal(fantasyOpenHtml.includes('matchday-trigger-meta'), false);
  assert.match(fantasyOpenHtml, /class="fantasy-sticky-bar"/);
  assert.match(fantasyOpenHtml, /id="btn-save-fantasy"/);
  assert.equal(fantasyOpenHtml.includes('id="btn-toggle-absent-fantasy"'), false);
  assert.equal(fantasyOpenHtml.includes('Afwezige Speler'), false);

  const standHtml = renderStandTab(ui);
  assertNoUnescapedInjection(standHtml, 'Stand tab');
  assert.match(standHtml, /class="is-me-row"/);

  // Competitie tab: pill navigation (Dubbel Plezier / Enkels / Interclub)
  // Dubbel Plezier is strictly doubles; singles show under Enkels
  const compTennisHtml = renderCompetitieTab({ ...ui, competitieSubTab: 'tennis' });
  assertNoUnescapedInjection(compTennisHtml, 'Competitie tennis');
  assert.match(compTennisHtml, /<h2 class="subnav-title">Competitie<\/h2>/);
  assert.match(compTennisHtml, /id="subtab-competitie-tennis"[^>]*aria-selected="true"[\s\S]*?Dubbel Plezier/);
  assert.match(compTennisHtml, /id="subtab-competitie-enkels"[^>]*aria-selected="false"[\s\S]*?Enkels/);
  assert.match(compTennisHtml, /id="subtab-competitie-interclub"[^>]*aria-selected="false"/);
  assert.equal(compTennisHtml.includes('subtab-competitie-fantasy'), false);
  assert.match(compTennisHtml, /<div class="section-label">On the court<\/div>/);
  assert.equal(compTennisHtml.includes('Op het gravel'), false);
  assert.match(compTennisHtml, /Dubbel Klassement/);
  assert.match(compTennisHtml, /<th class="text-right">Games<\/th>\s*<th class="text-right">Win%<\/th>/);
  assert.equal(compTennisHtml.includes('>Saldo<'), false);
  // Guest 'Bert' only played a singles match in makeHostileUi(), so hidden from Dubbel Klassement
  assert.equal(compTennisHtml.includes('Bert'), false);
  assert.equal(compTennisHtml.includes('Fantasy Klassement'), false);
  assert.equal(compTennisHtml.includes('Heren 35 - 3'), false);

  // Guest who played a doubles match IS visible in Dubbel Klassement; unused guest stays hidden
  const compTennisDoublesHtml = renderCompetitieTab({
    ...ui,
    competitieSubTab: 'tennis',
    state: {
      ...ui.state,
      players: [
        ...ui.state.players,
        { id: 'core-2', name: 'Core Twee', shortName: 'Core2', points: 25, isReplacement: false, avatarColor: '#0F4C3A' },
        { id: 'core-3', name: 'Core Drie', shortName: 'Core3', points: 15, isReplacement: false, avatarColor: '#0F4C3A' },
        { id: 'guest-0', name: 'Ongebruikte Gast', shortName: 'Ongebruikt', points: 10, isReplacement: true, avatarColor: '#5A6962' },
      ],
      matches: [
        ...ui.state.matches,
        {
          id: 'm-dbl-1',
          matchdayId: ui.state.matchdays[0].id,
          roundNumber: 1,
          courtNumber: 2,
          teamAIds: [ui.currentUserId, 'safe-1'],
          teamBIds: ['core-2', 'core-3'],
          teamARating: 50,
          teamBRating: 40,
          scoreA: 6,
          scoreB: 3,
          sets: [{ a: 6, b: 3 }],
          completed: true,
        },
      ],
    },
  });
  assert.match(compTennisDoublesHtml, /Bert/);
  assert.equal(compTennisDoublesHtml.includes('Ongebruikt'), false);

  // Competitie -> Enkels combines matchday singles (Speeldag) and casual singles (Los)
  const compEnkelsHtml = renderCompetitieTab({
    ...ui,
    competitieSubTab: 'enkels',
    state: {
      ...ui.state,
      casualMatches: [
        {
          id: 'cm-1',
          playedAt: '2026-12-20',
          playerAId: 'safe-1',
          playerBId: ui.currentUserId,
          scoreA: 6,
          scoreB: 2,
          sets: [{ a: 6, b: 2 }],
          createdBy: ui.currentUserId,
        },
      ],
    },
  });
  assertNoUnescapedInjection(compEnkelsHtml, 'Competitie enkels');
  assert.match(compEnkelsHtml, /id="subtab-competitie-enkels"[^>]*aria-selected="true"/);
  assert.match(compEnkelsHtml, /id="btn-add-casual-match"/);
  assert.match(compEnkelsHtml, /Enkel Klassement/);
  assert.match(compEnkelsHtml, /Gespeelde enkels \(2\)/);
  assert.match(compEnkelsHtml, />Speeldag</);
  assert.match(compEnkelsHtml, />Los</);
  assert.match(compEnkelsHtml, /data-edit-casual="cm-1"/);
  assert.equal(compEnkelsHtml.includes('data-delete-casual="cm-1"'), false);
  assert.match(compEnkelsHtml, /<th class="text-right">Games<\/th>\s*<th class="text-right">Win%<\/th>/);

  const compInterclubHtml = renderCompetitieTab({ ...ui, competitieSubTab: 'interclub', interclubMatches: [] });
  assertNoUnescapedInjection(compInterclubHtml, 'Competitie interclub');
  assert.match(compInterclubHtml, /id="subtab-competitie-interclub"[^>]*aria-selected="true"/);
  assert.match(compInterclubHtml, /Heren 35 - 3/);
  assert.equal(compInterclubHtml.includes('Tennis Klassement'), false);
  assert.equal(compInterclubHtml.includes('Fantasy Klassement'), false);

  // Stats tab: pill navigation (Hall of Fame / Spelers)
  const statsHofHtml = renderStatsTab({ ...ui, statsSubTab: 'hof' });
  assertNoUnescapedInjection(statsHofHtml, 'Stats HoF');
  assert.match(statsHofHtml, /<h2 class="subnav-title">Stats<\/h2>/);
  assert.match(statsHofHtml, /id="subtab-stats-hof"[^>]*aria-selected="true"/);
  assert.match(statsHofHtml, /id="subtab-stats-players"[^>]*aria-selected="false"/);
  assert.match(statsHofHtml, /Hall of Fame/);
  assert.equal(statsHofHtml.includes('Profielen & partners'), false);

  const statsPlayersHtml = renderStatsTab({ ...ui, statsSubTab: 'players' });
  assertNoUnescapedInjection(statsPlayersHtml, 'Stats Players');
  assert.match(statsPlayersHtml, /id="subtab-stats-players"[^>]*aria-selected="true"/);
  assert.match(statsPlayersHtml, /Profielen & partners/);
  assert.match(statsPlayersHtml, /data-open-player=/);

  // Stats tab includes casual matches in Hall of Fame & profiles
  const emptyStatsHtml = renderStatsTab({
    ...ui,
    statsSubTab: 'hof',
    state: { ...ui.state, matches: [], casualMatches: [] },
  });
  assert.match(emptyStatsHtml, /Nog geen uitslagen gespeeld/);

  const casualOnlyStatsHtml = renderStatsTab({
    ...ui,
    statsSubTab: 'hof',
    state: {
      ...ui.state,
      matches: [],
      casualMatches: [
        {
          id: 'cm-stats-1',
          playedAt: '2026-12-20',
          playerAId: 'safe-1',
          playerBId: ui.currentUserId,
          scoreA: 6,
          scoreB: 1,
          sets: [{ a: 6, b: 1 }],
          createdBy: 'safe-1',
        },
      ],
    },
  });
  assert.equal(casualOnlyStatsHtml.includes('Nog geen uitslagen gespeeld'), false);

  assert.match(standHtml, /data-open-player=/);

  // Interclub tab: empty state + populated upcoming/played + XSS escaping
  const interclubEmptyHtml = renderInterclubTab({ ...ui, interclubMatches: [] });
  assert.match(interclubEmptyHtml, /<h2 class="card-title">TPC Bocholt<\/h2>/);
  assert.match(interclubEmptyHtml, /Heren 35 · Afd\. 3/);
  assert.equal(interclubEmptyHtml.includes('Interclub — Heren 35 - 3'), false);
  assert.match(interclubEmptyHtml, /tennisenpadelvlaanderen\.be\/nl\/tennis\/tennis_interclub/);
  assert.match(interclubEmptyHtml, /Nog geen ontmoetingen gepland/);

  const interclubPopHtml = renderInterclubTab({
    ...ui,
    interclubMatches: [
      {
        id: 'ic-1',
        date: '2099-05-08',
        time: '19:00',
        venue: 'home',
        opponent: '<script>evil</script> TC Peer',
        location: '<img src=x onerror="alert(1)">',
        score: '',
      },
      {
        id: 'ic-2',
        date: '2026-04-17',
        time: '19:00',
        venue: 'away',
        opponent: 'TC Bree',
        location: 'Bree',
        score: '4-2',
      },
    ],
  });
  assertNoUnescapedInjection(interclubPopHtml, 'Interclub tab');
  assert.match(interclubPopHtml, /Aankomende ontmoetingen \(1\)/);
  assert.match(interclubPopHtml, /Afgelopen \/ gespeeld \(1\)/);
  assert.match(interclubPopHtml, /TC Bree/);
  assert.match(interclubPopHtml, /4-2/);
});

test('Alle 6 modals renderen schoon en escapen vijandige payloads', () => {
  const ui = makeHostileUi();
  const modals = [
    { type: 'score', payload: { matchId: ui.state.matches[0].id, sets: [{ a: 6, b: 4 }, { a: 2, b: 3 }], activeSetIdx: 1 } },
    { type: 'award', payload: {} },
    { type: 'addGuest', payload: {} },
    { type: 'notifications', payload: {} },
    { type: 'matchdayPicker', payload: { year: 2026, month: 11, selectedDate: '2026-12-20' } },
    { type: 'newMatchday', payload: { initialDate: '2026-12-20', date: '2026-12-20' } },
    { type: 'settings', payload: {} },
    { type: 'playerProfile', payload: { playerId: 'safe-1', history: [ui.currentUserId] } },
    { type: 'confirm', payload: { title: '<script>t</script>', message: '<img src=x onerror=1>', confirmLabel: '<b>OK</b>', confirmTone: 'btn-clay" onclick="evil()' } },
  ];

  for (const modal of modals) {
    const html = renderModal({ ...ui, modal });
    assert.ok(html.length > 50, `Modal ${modal.type} returned empty HTML`);
    assertNoUnescapedInjection(html, `Modal ${modal.type}`);
  }

  // Settings modal must show active push state, theme toggle and valid tennisstats link only for digits-only ID
  const settingsHtml = renderModal({ ...ui, themeMode: 'light', modal: { type: 'settings', payload: {} } });
  assert.match(settingsHtml, /Aan op toestel/);
  assert.match(settingsHtml, /data-set-theme="system"/);
  assert.match(settingsHtml, /data-set-theme="light" aria-pressed="true"/);
  assert.match(settingsHtml, /data-set-theme="dark"/);
  assert.match(settingsHtml, /data-set-zoom-lock="on" aria-pressed="true"/);
  assert.match(settingsHtml, /data-set-zoom-lock="off"/);
  assert.match(settingsHtml, /tennisstats\.be\/speler\/1026569/);
  assert.equal(settingsHtml.includes('tennisstats.be/speler/123'), false);
  // Installeren-knop (iOS + Android in één knop)
  assert.match(settingsHtml, /id="btn-install-app"/);
  const settingsInstalledHtml = renderModal({ ...ui, isStandalone: true, modal: { type: 'settings', payload: {} } });
  assert.match(settingsInstalledHtml, /Geïnstalleerd/);
  assert.equal(settingsInstalledHtml.includes('id="btn-install-app"'), false);
  const settingsIosHelpHtml = renderModal({ ...ui, isStandalone: false, isIOS: true, showInstallHelp: true, modal: { type: 'settings', payload: {} } });
  assert.match(settingsIosHelpHtml, /Op iPhone \/ iPad \(Safari\)/);
  assert.match(settingsIosHelpHtml, /Zet op beginscherm/);
  const settingsAndroidHelpHtml = renderModal({ ...ui, isStandalone: false, isIOS: false, showInstallHelp: true, modal: { type: 'settings', payload: {} } });
  assert.match(settingsAndroidHelpHtml, /Op Android \/ browser/);

  // Player profile modal renders KPIs, back button, valid tennisstats link and H2H
  const profileHtml = renderModal({ ...ui, modal: { type: 'playerProfile', payload: { playerId: 'safe-1', history: [ui.currentUserId] } } });
  assert.match(profileHtml, /id="btn-profile-back"/);
  assert.match(profileHtml, /tennisstats\.be\/speler\/1026569/);
  assert.match(profileHtml, /Duo's &amp; rivalen|Duo's & rivalen/);
  assert.match(profileHtml, /Laatste 1 wedstrijden/);
  assert.match(profileHtml, /Alle partners &amp; tegenstanders|Alle partners & tegenstanders/);
  assertNoUnescapedInjection(profileHtml, 'Player profile safe-1');

  // Hostile player profile escapes everything cleanly and blocks invalid tennisstats ID
  const hostileProfileHtml = renderModal({ ...ui, modal: { type: 'playerProfile', payload: { playerId: ui.currentUserId, history: [] } } });
  assertNoUnescapedInjection(hostileProfileHtml, 'Player profile hostile');
  assert.equal(hostileProfileHtml.includes('tennisstats.be/speler/123'), false);

  // Month overview picker: non-Wednesday matchday, candidate date CTA & empty month jump chip
  const pickerHtml = renderModal({
    ...ui,
    modal: { type: 'matchdayPicker', payload: { year: 2026, month: 11, selectedDate: '2026-12-19' } },
  });
  assert.match(pickerHtml, /December 2026/i);
  assert.match(pickerHtml, /data-cal-date="2026-12-19"/);
  assert.match(pickerHtml, /id="btn-cal-start-date"/);
  assert.match(pickerHtml, /Zaterdag 19 dec/i);
  assert.match(pickerHtml, /data-cal-select-md=/);
  assertNoUnescapedInjection(pickerHtml, 'Matchday picker');

  const emptyPickerHtml = renderModal({
    ...ui,
    modal: { type: 'matchdayPicker', payload: { year: 2026, month: 10, selectedDate: null } },
  });
  assert.match(emptyPickerHtml, /Geen speeldagen in november 2026/i);
  assert.match(emptyPickerHtml, /data-cal-jump="2026-11"/);

  // Award modal uses tactile cards & chips instead of native <select>
  const awardModalHtml = renderModal({
    ...ui,
    modal: { type: 'award', payload: { awardKey: 'derde_helft', playerId: 'safe-1', note: 'test' } },
  });
  assert.match(awardModalHtml, /data-select-award-key="derde_helft"/);
  assert.match(awardModalHtml, /data-select-award-player="safe-1"/);
  assert.equal(awardModalHtml.includes('<select'), false);
  assertNoUnescapedInjection(awardModalHtml, 'Award modal cards');

  // Interclub modal renders cleanly and escapes hostile values
  const icModalHtml = renderModal({
    ...ui,
    modal: {
      type: 'interclubMatch',
      payload: {
        id: 'ic-1',
        date: '2099-05-08',
        time: '19:00',
        venue: 'away',
        opponent: '<script>x</script>',
        location: '<img src=x onerror=1>',
        score: '<b>4-2</b>',
      },
    },
  });
  assert.match(icModalHtml, /id="btn-confirm-interclub"/);
  assert.match(icModalHtml, /data-delete-interclub="ic-1"/);
  assert.match(icModalHtml, /data-ic-venue="away" aria-pressed="true"/);
  assertNoUnescapedInjection(icModalHtml, 'Interclub modal');

  // Casual singles modal renders cleanly and escapes hostile values
  const casualModalHtml = renderModal({
    ...ui,
    modal: {
      type: 'casualMatch',
      payload: {
        id: 'cm-edit',
        playedAt: '2026-12-20',
        playerAId: ui.currentUserId,
        playerBId: 'safe-1',
        sets: [{ a: 6, b: 4 }, { a: 3, b: 2 }],
        activeSetIdx: 1,
      },
    },
  });
  assert.match(casualModalHtml, /class="modal modal-casual"/);
  assert.match(casualModalHtml, /id="casual-date-input" value="2026-12-20"/);
  assert.match(casualModalHtml, /id="btn-confirm-casual-match"/);
  assert.match(casualModalHtml, /data-delete-casual="cm-edit"/);
  assert.match(casualModalHtml, /Losse enkel · Buiten Fantasy/);
  assert.equal(casualModalHtml.includes('Snelle score'), false);
  assert.equal(casualModalHtml.includes('data-casual-preset-score'), false);
  assertNoUnescapedInjection(casualModalHtml, 'Casual match modal');

  // Nieuwe losse enkel start met eigen speler links, geen standaard tegenstander rechts en lege score
  const freshCasualModalHtml = renderModal({
    ...ui,
    modal: {
      type: 'casualMatch',
      payload: {
        id: null,
        playedAt: '2026-12-21',
        playerAId: ui.currentUserId,
        playerBId: '',
        sets: [{ a: null, b: null }],
        activeSetIdx: 0,
      },
    },
  });
  assert.match(freshCasualModalHtml, /<option value="" selected>Kies speler\.\.\.<\/option>/);
  assert.equal(freshCasualModalHtml.includes('Vul de score in met + / −'), false);
  assert.equal(freshCasualModalHtml.includes('score-summary-bar'), false);
  assert.match(freshCasualModalHtml, /stepper-val is-empty">–</);

  // Matchday summary helper
  const summary = getMatchdaySummary(ui.state.matchdays[0], ui.state.matches);
  assert.equal(summary.kind, 'completed');
  assert.equal(summary.roundsCount, 1);
  assert.match(summary.meta, /1 ronde/);

  // Compact attendance rows separate confirmed, declined & pending cleanly
  const rsvpUi = {
    ...ui,
    state: {
      ...ui.state,
      players: [
        { id: 'p-yes', name: 'Tom Test', shortName: 'Tom', points: 25, isReplacement: false, avatarColor: '#0F4C3A' },
        { id: 'p-no', name: 'Tim Test', shortName: 'Tim', points: 20, isReplacement: false, avatarColor: '#C2542D' },
        { id: 'p-wait', name: 'Bart Test', shortName: 'Bart', points: 15, isReplacement: false, avatarColor: '#5A6962' },
        { id: 'g-yes', name: 'Katleen Gast', shortName: 'Katleen', points: 55, isReplacement: true, avatarColor: '#0F4C3A' },
      ],
      matchdays: [
        {
          id: 'md-rsvp',
          date: '2026-12-23',
          label: 'Woensdag 23 dec',
          status: 'open',
          attendingPlayerIds: ['p-yes', 'g-yes'],
          rsvp: { 'p-yes': 'yes', 'p-no': 'no', 'g-yes': 'yes' },
        },
      ],
      matches: [],
      awards: [],
    },
    currentUserId: 'p-yes',
    selectedMatchdayId: 'md-rsvp',
  };
  const rsvpHtml = renderWoensdagTab(rsvpUi);
  assert.match(rsvpHtml, /Aanwezig[\s\S]*Tom[\s\S]*Katleen[\s\S]*\(gast\)/);
  assert.match(rsvpHtml, /attendance-status-icon is-yes[^>]*aria-label="Aanwezig"/);
  assert.match(rsvpHtml, /attendance-status-icon is-no[^>]*aria-label="Afwezig"/);
  assert.match(rsvpHtml, /Afwezig[\s\S]*Tim/);
  assert.match(rsvpHtml, /Wachten[\s\S]*Bart/);
  assert.match(rsvpHtml, /id="btn-open-guest-modal"/);
  assert.match(rsvpHtml, /data-toggle-attend="g-yes"/);
  // Gasten staan niet meer als aparte pillenrij in het aanwezigheidsoverzicht
  assert.equal(rsvpHtml.includes('attendance-guests-row'), false);
  assert.match(rsvpHtml, /class="attendance-count">2\/8</);
  assert.match(rsvpHtml, /guest-count-hint">\(1\)</);
  // De Gasten-modal bevat zowel bestaande gasten (1-tik toggle) als het formulier voor een nieuwe gast
  const guestModalHtml = renderModal({ ...rsvpUi, modal: { type: 'addGuest', payload: {} } });
  assert.match(guestModalHtml, /Bestaande gasten/);
  assert.match(guestModalHtml, /data-toggle-attend="g-yes"[^>]*aria-pressed="true"/);
  assert.match(guestModalHtml, /Katleen Gast/);
  assert.match(guestModalHtml, /id="guest-name-input"/);
  assert.match(guestModalHtml, /id="guest-pts-input"/);
  assert.match(guestModalHtml, /id="btn-confirm-add-guest"/);
  // Wanneer je jezelf op aanwezig hebt gezet: compacte bevestigingsbalk + 1-tik "Toch niet" + geen "Nog X nodig" pil
  assert.match(rsvpHtml, /class="rsvp-card is-confirmed-yes"/);
  assert.match(rsvpHtml, /Aanwezig doorgegeven/);
  assert.match(rsvpHtml, /data-my-rsvp="no"[^>]*>\s*Toch niet\s*</);
  assert.equal(/Nog \d+ nodig/.test(rsvpHtml), false);

  // Nog niet bevestigd -> volledige vraag + Aanwezig / Afwezig knoppen
  const unconfirmedHtml = renderWoensdagTab({ ...rsvpUi, currentUserId: 'p-wait' });
  assert.match(unconfirmedHtml, /Speel je mee op/);
  assert.match(unconfirmedHtml, /data-my-rsvp="yes"/);
  assert.match(unconfirmedHtml, /data-my-rsvp="no"/);
  assert.equal(unconfirmedHtml.includes('Aanwezig doorgegeven'), false);

  // Ook als de loting al gedaan is en het blok ingeklapt staat, is "Toch niet" met 1 tik bereikbaar
  const draftedConfirmedHtml = renderWoensdagTab(ui);
  assert.match(draftedConfirmedHtml, /Aanwezigheden/);
  assert.match(draftedConfirmedHtml, /data-my-rsvp="no"[^>]*>\s*Toch niet\s*</);
});

test('Hash router (parseRouteHash, formatRouteHash, applyRouteToUi) & gedeelde renderSetEditor', () => {
  assert.equal(parseRouteHash(''), null);
  assert.equal(parseRouteHash('#onbekend'), null);
  assert.deepEqual(parseRouteHash('#speeldag'), { activeTab: 'woensdag', subTab: null });
  assert.deepEqual(parseRouteHash('#competitie/enkels'), { activeTab: 'competitie', subTab: 'enkels' });
  assert.deepEqual(parseRouteHash('#competitie/ongeldig'), { activeTab: 'competitie', subTab: 'tennis' });
  assert.deepEqual(parseRouteHash('#fantasy/klassement'), { activeTab: 'fantasy', subTab: 'klassement' });
  assert.deepEqual(parseRouteHash('#stats/players'), { activeTab: 'stats', subTab: 'players' });

  const ui = { activeTab: 'woensdag', fantasySubTab: 'ploeg', competitieSubTab: 'tennis', statsSubTab: 'hof' };
  assert.equal(formatRouteHash(ui), '#speeldag');
  assert.equal(applyRouteToUi(ui, parseRouteHash('#competitie/enkels')), true);
  assert.equal(formatRouteHash(ui), '#competitie/enkels');
  assert.equal(applyRouteToUi(ui, parseRouteHash('#competitie/enkels')), false);

  const editorHtml = renderSetEditor({
    sets: [{ a: 6, b: 2 }],
    activeSetIdx: 0,
    nameA: '<script>A</script>',
    nameB: 'Bert',
    attrPrefix: 'casual',
  });
  assertNoUnescapedInjection(editorHtml, 'renderSetEditor');
  assert.match(editorHtml, /data-casual-step-score="a"/);
  assert.match(editorHtml, /id="btn-casual-add-set"/);

  // Swipe-down modal dismiss thresholds
  assert.equal(shouldDismissOnSwipe({ dy: 30, velocity: 0.2 }), false);
  assert.equal(shouldDismissOnSwipe({ dy: 110, velocity: 0.1 }), true);
  assert.equal(shouldDismissOnSwipe({ dy: 55, velocity: 0.7 }), true);
  assert.equal(shouldDismissOnSwipe({ dy: 20, velocity: 1.5 }), false);
});

test('Tennisbal FAB enkel zichtbaar op huidige actieve speeldag van de homepagina', () => {
  const state = {
    matchdays: [
      { id: 'md-past', date: '2026-12-16', status: 'completed' },
      { id: 'md-current', date: '2026-12-23', status: 'open' },
      { id: 'md-future', date: '2026-12-30', status: 'open' },
    ],
  };

  assert.equal(getCurrentMatchdayId(state, '2026-12-21'), 'md-current');
  assert.equal(
    isHomeFabVisible({ activeTab: 'woensdag', selectedMatchdayId: 'md-current', state }, '2026-12-21'),
    true
  );
  // Vorige (gespeelde) ontmoeting -> bal verdwijnt
  assert.equal(
    isHomeFabVisible({ activeTab: 'woensdag', selectedMatchdayId: 'md-past', state }, '2026-12-21'),
    false
  );
  // Andere (toekomstige) ontmoeting -> bal verdwijnt
  assert.equal(
    isHomeFabVisible({ activeTab: 'woensdag', selectedMatchdayId: 'md-future', state }, '2026-12-21'),
    false
  );
  // Andere tabbladen -> bal blijft verborgen
  assert.equal(
    isHomeFabVisible({ activeTab: 'competitie', selectedMatchdayId: 'md-current', state }, '2026-12-21'),
    false
  );
  // Fallback als alle speeldagen open zijn in het verleden -> kiest oudste open
  const fallbackState = {
    matchdays: [
      { id: 'md-old-open', date: '2026-12-09', status: 'open' },
      { id: 'md-older-done', date: '2026-12-02', status: 'completed' },
    ],
  };
  assert.equal(getCurrentMatchdayId(fallbackState, '2026-12-21'), 'md-old-open');
});

test('Losse enkel tussen vaste spelers toont bevestigingsverzoek aan tegenstander', () => {
  const baseState = {
    players: [
      { id: 'reg-1', name: 'Tom Test', shortName: 'Tom', points: 25, isReplacement: false, avatarColor: '#0F4C3A' },
      { id: 'reg-2', name: 'Bart Test', shortName: 'Bart', points: 20, isReplacement: false, avatarColor: '#C2542D' },
    ],
    matchdays: [
      { id: 'md-1', date: '2026-12-23', label: 'Woensdag 23 dec', status: 'open', attendingPlayerIds: [], rsvp: { 'reg-1': 'yes', 'reg-2': 'yes' } },
    ],
    matches: [],
    awards: [],
    fantasyPicks: [],
    casualMatches: [
      {
        id: 'cm-pend',
        playedAt: '2026-12-21',
        playerAId: 'reg-1',
        playerBId: 'reg-2',
        scoreA: 6,
        scoreB: 4,
        sets: [{ a: 6, b: 4 }],
        confirmationStatus: 'pending',
        createdBy: 'reg-1',
      },
    ],
  };

  // Indiener ziet "Wacht op Bart" maar geen "Bevestig score"-knop
  const submitterEnkels = renderCompetitieTab({
    state: baseState,
    currentUserId: 'reg-1',
    activeTab: 'competitie',
    competitieSubTab: 'enkels',
  });
  assert.match(submitterEnkels, /Wacht op bevestiging \(1\)/);
  assert.match(submitterEnkels, /Wacht op Bart/);
  assert.equal(submitterEnkels.includes('data-confirm-casual="cm-pend"'), false);

  // Tegenstander ziet zowel op Home als bij Enkels een directe "Bevestig"-knop
  const opponentEnkels = renderCompetitieTab({
    state: baseState,
    currentUserId: 'reg-2',
    activeTab: 'competitie',
    competitieSubTab: 'enkels',
  });
  assert.match(opponentEnkels, /data-confirm-casual="cm-pend"/);
  const opponentHome = renderWoensdagTab({
    state: baseState,
    currentUserId: 'reg-2',
    activeTab: 'woensdag',
    selectedMatchdayId: 'md-1',
  });
  assert.match(opponentHome, /Bevestig losse enkel/);

  // Meldingen-modal toont bevestigingsverzoek enkel aan de tegenstander
  const submitterNotifs = renderModal({
    state: baseState,
    currentUserId: 'reg-1',
    modal: { type: 'notifications', payload: {} },
  });
  assert.match(submitterNotifs, /Geen openstaande meldingen/);
  const opponentNotifs = renderModal({
    state: baseState,
    currentUserId: 'reg-2',
    modal: { type: 'notifications', payload: {} },
  });
  assert.match(opponentNotifs, /modal-backdrop--top/);
  assert.match(opponentNotifs, /modal-notifications/);
  assert.match(opponentNotifs, /1 te bevestigen/);
  assert.match(opponentNotifs, /Tom vs Bart/);
  assert.match(opponentNotifs, /data-confirm-casual="cm-pend"/);
  assert.match(opponentNotifs, /data-edit-casual="cm-pend"/);
  assert.match(opponentHome, /data-confirm-casual="cm-pend"/);
});

test('Fantasy UI toont aanwezigheidsbonus en duidelijke Gouden Tip (zonder jargon)', () => {
  const ui = makeHostileUi();

  // Aanwezige gebruiker op Ploeg-tab ziet actieve bonus-chip + regel in puntentelling
  const presentPloeg = renderFantasyTab({ ...ui, fantasySubTab: 'ploeg' });
  assert.match(presentPloeg, /📍 Aanwezig · \+5 pt/);
  assert.match(presentPloeg, /<span>Aanwezig \(manager\)<\/span><strong>\+5<\/strong>/);
  assert.match(presentPloeg, /<span>Punten<\/span>/);
  assert.equal(presentPloeg.includes('<span>Prijs</span>'), false);

  // Gouden Tip legt duidelijk in gewone taal uit waarom je die speler kiest (geen "Waarde-index" jargon)
  assert.match(presentPloeg, /Gouden Tip · /);
  assert.match(presentPloeg, /beste prijs-kwaliteit/);
  assert.equal(presentPloeg.includes('Waarde-index'), false);

  // Afwezige gebruiker op open speeldag (met loting) ziet subtiele nudge-chip om mee te spelen
  const absentUi = {
    ...ui,
    fantasySubTab: 'ploeg',
    state: {
      ...ui.state,
      matchdays: [{ ...ui.state.matchdays[0], date: '2099-12-23', status: 'open', attendingPlayerIds: ['safe-1'] }],
      matches: [{ ...ui.state.matches[0], completed: false }],
    },
  };
  const absentPloeg = renderFantasyTab(absentUi);
  assert.match(absentPloeg, /📍 Speel mee · \+5 pt/);

  // Punten-tab toont podium + dropdown met subtotalen per speler & aanwezigheidsbonus
  const ploegenHtml = renderFantasyTab({ ...ui, fantasySubTab: 'ploegen' });
  assert.match(ploegenHtml, /fantasy-podium-stage/);
  assert.match(ploegenHtml, /fantasy-results-list/);
  assert.match(ploegenHtml, /fantasy-bd-total/);
  assert.match(ploegenHtml, /📍 Aanwezigheidsbonus/);
  assert.match(ploegenHtml, /\+5 pt/);

  // Geen loting blokkeert Fantasy-selectie en toont wachtbox
  const noDraftUi = {
    ...ui,
    fantasySubTab: 'ploeg',
    state: {
      ...ui.state,
      matchdays: [{ ...ui.state.matchdays[0], date: '2099-12-23', status: 'open', attendingPlayerIds: [ui.currentUserId], rsvp: { [ui.currentUserId]: 'yes' } }],
      matches: [],
    },
  };
  const noDraftHtml = renderFantasyTab(noDraftUi);
  assert.match(noDraftHtml, /Wachten op de loting/);
  assert.match(noDraftHtml, /Nog geen loting/);
  assert.equal(noDraftHtml.includes('id="btn-save-fantasy"'), false);

  // Dynamisch gastbudget toont +bonus chip wanneer gelote pool > core baseline
  const guestBudgetUi = {
    ...ui,
    fantasySubTab: 'ploeg',
    state: {
      ...ui.state,
      players: [
        { id: 'c1', name: 'Core Een', shortName: 'Core1', points: 55, isReplacement: false, avatarColor: '#0F4C3A' },
        { id: 'c2', name: 'Core Twee', shortName: 'Core2', points: 55, isReplacement: false, avatarColor: '#0F4C3A' },
        { id: 'c3', name: 'Core Drie', shortName: 'Core3', points: 45, isReplacement: false, avatarColor: '#0F4C3A' },
      ],
      matchdays: [{ id: 'md-dyn', date: '2099-12-23', label: 'Woensdag 23 dec', status: 'open', attendingPlayerIds: ['c1', 'c2', 'c3'], rsvp: { c1: 'yes', c2: 'yes', c3: 'yes' } }],
      matches: [{ id: 'm-dyn', matchdayId: 'md-dyn', teamAIds: ['c1', 'c2'], teamBIds: ['c3'], completed: false }],
      fantasyPicks: [],
    },
    currentUserId: 'c1',
    selectedMatchdayId: 'md-dyn',
    draftPickedIds: [],
    draftCaptainId: null,
  };
  const guestBudgetHtml = renderFantasyTab(guestBudgetUi);
  // pool = 155 -> 155 * 0.53 = 82.15 -> 80 (+15 gastbudget)
  assert.match(guestBudgetHtml, /\/ 80</);
  assert.match(guestBudgetHtml, /\+15 gastbudget/);
  // Overbodige "Nog X ptn over" tekst is verwijderd
  assert.equal(/Nog \d+ ptn over/.test(guestBudgetHtml), false);

  // Award-herinnering op speeldag-tab verschijnt pas als alle scores ingevuld zijn én gebruiker nog niet stemde
  const allScoredNotVotedUi = {
    ...ui,
    activeTab: 'woensdag',
    state: {
      ...ui.state,
      matches: [
        { ...ui.state.matches[0], id: 'm-1', courtNumber: 1, completed: true },
        { ...ui.state.matches[0], id: 'm-2', courtNumber: 2, completed: true },
      ],
      awards: [],
    },
  };
  const awardBannerHtml = renderWoensdagTab(allScoredNotVotedUi);
  assert.match(awardBannerHtml, /award-reminder-banner/);
  assert.match(awardBannerHtml, /data-open-award-modal="true"/);

  // Verdwijnt zodra 1 wedstrijd nog open staat
  const partialScoredHtml = renderWoensdagTab({
    ...allScoredNotVotedUi,
    state: {
      ...allScoredNotVotedUi.state,
      matches: [
        { ...ui.state.matches[0], id: 'm-1', courtNumber: 1, completed: true },
        { ...ui.state.matches[0], id: 'm-2', courtNumber: 2, completed: false },
      ],
    },
  });
  assert.equal(partialScoredHtml.includes('award-reminder-banner'), false);

  // Verdwijnt zodra gebruiker al gestemd heeft
  const alreadyVotedHtml = renderWoensdagTab({
    ...allScoredNotVotedUi,
    state: { ...allScoredNotVotedUi.state, awards: ui.state.awards },
  });
  assert.equal(alreadyVotedHtml.includes('award-reminder-banner'), false);

  // Fantasy lineup strip toont 4 slots + captain badge + podium kaarten op Punten
  const lineupHtml = renderFantasyTab({ ...ui, fantasySubTab: 'ploeg' });
  assert.match(lineupHtml, /class="fantasy-lineup-strip"/);
  assert.match(lineupHtml, /class="fantasy-slot is-empty"/);
  assert.match(lineupHtml, /is-captain/);
  assert.match(lineupHtml, /fantasy-remove-btn/);
  const podiumHtml = renderFantasyTab({ ...ui, fantasySubTab: 'ploegen' });
  assert.match(podiumHtml, /fantasy-podium-col is-rank-1/);
  assert.match(podiumHtml, /🥇/);
  assert.match(podiumHtml, /Totaal/);

  // Unified notification bell bevat ook open Fantasy, Award & RSVP meldingen
  const unifiedNotifs = renderModal({
    ...allScoredNotVotedUi,
    state: {
      ...allScoredNotVotedUi.state,
      fantasyPicks: [],
      matchdays: [
        ...allScoredNotVotedUi.state.matchdays,
        { id: 'md-rsvp-open', date: '2099-12-30', label: 'Woensdag 30 dec', status: 'open', attendingPlayerIds: [], rsvp: {} },
        { id: 'md-draft-open', date: '2099-12-23', label: 'Woensdag 23 dec', status: 'open', attendingPlayerIds: [ui.currentUserId], rsvp: {} },
      ],
      matches: [
        ...allScoredNotVotedUi.state.matches,
        { id: 'm-open-1', matchdayId: 'md-draft-open', teamAIds: [ui.currentUserId], teamBIds: ['safe-1'], completed: false },
      ],
    },
    modal: { type: 'notifications', payload: {} },
  });
  assert.match(unifiedNotifs, /Award van de avond kiezen/);
  assert.match(unifiedNotifs, /Fantasy-ploeg invullen/);
  assert.match(unifiedNotifs, /Speel je mee\?/);
});
