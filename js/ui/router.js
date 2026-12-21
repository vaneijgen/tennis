// Lichte hash-router voor tabbladen & sub-tabbladen (Android Terug-knop & deelbare URL's)
const TAB_ALIASES = {
  speeldag: 'woensdag',
  woensdag: 'woensdag',
  fantasy: 'fantasy',
  competitie: 'competitie',
  stats: 'stats',
};

const VALID_SUBTABS = {
  fantasy: ['ploeg', 'ploegen', 'klassement'],
  competitie: ['tennis', 'enkels', 'interclub'],
  stats: ['hof', 'players'],
};

const DEFAULT_SUBTAB = {
  fantasy: 'ploeg',
  competitie: 'tennis',
  stats: 'hof',
};

const HASH_TAB_NAME = {
  woensdag: 'speeldag',
  fantasy: 'fantasy',
  competitie: 'competitie',
  stats: 'stats',
};

export function parseRouteHash(rawHash = '') {
  const cleaned = String(rawHash || '')
    .replace(/^#\/?/, '')
    .trim()
    .toLowerCase();
  if (!cleaned) return null;

  const [rawTab, rawSub] = cleaned.split('/').filter(Boolean);
  const activeTab = TAB_ALIASES[rawTab];
  if (!activeTab) return null;

  const validSubs = VALID_SUBTABS[activeTab];
  if (!validSubs) return { activeTab, subTab: null };

  const subTab = validSubs.includes(rawSub) ? rawSub : DEFAULT_SUBTAB[activeTab];
  return { activeTab, subTab };
}

export function formatRouteHash(ui) {
  const tabKey = ui?.activeTab || 'woensdag';
  const hashTab = HASH_TAB_NAME[tabKey] || 'speeldag';
  if (tabKey === 'fantasy') {
    const sub = VALID_SUBTABS.fantasy.includes(ui?.fantasySubTab)
      ? ui.fantasySubTab
      : DEFAULT_SUBTAB.fantasy;
    return `#${hashTab}/${sub}`;
  }
  if (tabKey === 'competitie') {
    const sub = VALID_SUBTABS.competitie.includes(ui?.competitieSubTab)
      ? ui.competitieSubTab
      : DEFAULT_SUBTAB.competitie;
    return `#${hashTab}/${sub}`;
  }
  if (tabKey === 'stats') {
    const sub = VALID_SUBTABS.stats.includes(ui?.statsSubTab)
      ? ui.statsSubTab
      : DEFAULT_SUBTAB.stats;
    return `#${hashTab}/${sub}`;
  }
  return `#${hashTab}`;
}

export function applyRouteToUi(ui, route) {
  if (!ui || !route?.activeTab) return false;
  let changed = false;
  if (ui.activeTab !== route.activeTab) {
    ui.activeTab = route.activeTab;
    changed = true;
  }
  if (route.activeTab === 'fantasy' && route.subTab && ui.fantasySubTab !== route.subTab) {
    ui.fantasySubTab = route.subTab;
    changed = true;
  }
  if (route.activeTab === 'competitie' && route.subTab && ui.competitieSubTab !== route.subTab) {
    ui.competitieSubTab = route.subTab;
    changed = true;
  }
  if (route.activeTab === 'stats' && route.subTab && ui.statsSubTab !== route.subTab) {
    ui.statsSubTab = route.subTab;
    changed = true;
  }
  return changed;
}
