// Standaard spelerslijst, invallers, grappige awards en optionele demo-historiek

export const DEFAULT_PLAYERS = [
  {
    id: 'maarten',
    name: 'Maarten Mallet',
    shortName: 'Maarten',
    points: 40,
    tennisstatsId: '1209796',
    isReplacement: false,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#0F4C3A',
  },
  {
    id: 'bert',
    name: 'Bert Croimans',
    shortName: 'Bert',
    points: 30,
    tennisstatsId: '1026569',
    isReplacement: false,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#C85A2D',
  },
  {
    id: 'tim',
    name: 'Tim Mallet',
    shortName: 'Tim',
    points: 25,
    tennisstatsId: '1268805',
    isReplacement: false,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#1B6B52',
  },
  {
    id: 'dirk',
    name: 'Dirk Baeten',
    shortName: 'Dirk',
    points: 10,
    tennisstatsId: '1268349',
    isReplacement: false,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#A6441E',
  },
  {
    id: 'tom',
    name: 'Tom Mallet',
    shortName: 'Tom',
    points: 5,
    tennisstatsId: '1286717',
    isReplacement: false,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#2E7D63',
  },
  {
    id: 'bjorn',
    name: 'Bjorn Simons',
    shortName: 'Bjorn',
    points: 5,
    tennisstatsId: '1209801',
    isReplacement: false,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#D97236',
  },
  {
    id: 'berty',
    name: 'Berty Van Eijgen',
    shortName: 'Berty',
    points: 5,
    tennisstatsId: '1209805',
    isReplacement: false,
    isAdmin: true,
    pinHash: null,
    avatarColor: '#0B3B2D',
  },
  {
    id: 'joris',
    name: 'Joris Schouteden',
    shortName: 'Joris',
    points: 3,
    tennisstatsId: '1209800',
    isReplacement: false,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#B85026',
  },
  {
    id: 'katleen',
    name: 'Katleen Swennen',
    shortName: 'Katleen',
    points: 55,
    tennisstatsId: '954486',
    isReplacement: true,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#8E3B59',
  },
  {
    id: 'sam',
    name: 'Sam Aerts',
    shortName: 'Sam',
    points: 10,
    tennisstatsId: '947842',
    isReplacement: true,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#4A6FA5',
  },
  {
    id: 'stef',
    name: 'Stef Paredis',
    shortName: 'Stef',
    points: 35,
    tennisstatsId: '929231',
    isReplacement: true,
    isAdmin: false,
    pinHash: null,
    avatarColor: '#7A5C38',
  },
];

export const FUNNY_AWARDS = [
  {
    key: 'derde_helft',
    emoji: '🍺',
    title: 'Derde Helft Kampioen',
    description: 'Onbetwiste MVP in de kantine na de match',
    fantasyPoints: 3,
  },
  {
    key: 'de_muur',
    emoji: '🧱',
    title: 'De Muur',
    description: 'Bracht werkelijk elke onmogelijke bal terug',
    fantasyPoints: 3,
  },
  {
    key: 'service_kanon',
    emoji: '💣',
    title: 'Service Kanon',
    description: 'Meeste aces en onhoudbare opslagen',
    fantasyPoints: 3,
  },
  {
    key: 'pechvogel',
    emoji: '🌧️',
    title: 'Pechvogel',
    description: 'Meeste pechballen, netbanden tegen of nipte missers',
    fantasyPoints: 2,
  },
  {
    key: 'mcenroe',
    emoji: '😤',
    title: 'McEnroe Award',
    description: 'Meeste discussie over de lijnen ("Die was IN!")',
    fantasyPoints: 1,
  },
  {
    key: 'dubbele_fout',
    emoji: '🎁',
    title: 'Gulle Gever',
    description: 'Dubbele fouten op belangrijke punten of gemakkelijke ballen gemist',
    fantasyPoints: -1,
  },
  {
    key: 'netband',
    emoji: '🍀',
    title: 'Geluksvogel',
    description: 'Meeste geluksballen via de netband',
    fantasyPoints: -2,
  },
];

export const FANTASY_RULES = {
  PLAYED: 2,
  WIN: 10,
  DRAW: 5,
  PER_SET_WON: 3, // extra punten per gewonnen afgewerkte set
  PER_GAME_WON: 1,
  BAGEL_BONUS: 6, // 6-0 of hoger met 0 tegen
  GIANT_KILLER_BONUS: 8, // winnen tegen duo met >= 10 ptn hogere rating
  GIANT_KILLER_THRESHOLD: 10,
  CONFIDENCE_BOOSTER_MULTIPLIER: 2.5, // kapitein-multiplier als je jezelf kiest én wint (i.p.v. 2x)
  ATTENDANCE_BONUS: 5, // extra manager-punten als je zelf aanwezig bent op de speeldag
};

export function formatLocalISO(date = new Date()) {
  const d = new Date(date);
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function addDaysISO(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatLocalISO(dt);
}

export function cleanMatchdayLabel(label) {
  return String(label || '').replace(/^Woensdag\s+wo\s+/i, 'Woensdag ');
}

export function getNextWednesdayISO(fromDate = new Date()) {
  const d = new Date(fromDate);
  const day = d.getDay(); // 0=zo, 3=wo
  const diff = (3 - day + 7) % 7;
  d.setDate(d.getDate() + diff);
  return formatLocalISO(d);
}

export function getPreviousWednesdayISO(fromDate = new Date()) {
  const d = new Date(fromDate);
  const day = d.getDay();
  const diff = day >= 3 ? day - 3 : day + 4;
  d.setDate(d.getDate() - (diff === 0 ? 7 : diff));
  return formatLocalISO(d);
}

export function formatDutchDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('nl-BE', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatMatchdayLabel(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const weekday = date.toLocaleDateString('nl-BE', { weekday: 'long' });
  const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capitalized} ${formatDutchDate(isoDate)}`;
}

export function parseISODate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const check = new Date(year, month, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month ||
    check.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatDutchMonthYear(year, month) {
  const date = new Date(year, month, 1);
  const label = date.toLocaleDateString('nl-BE', {
    month: 'long',
    year: 'numeric',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatDutchShortWeekday(isoDate) {
  const parsed = parseISODate(isoDate);
  if (!parsed) return '';
  const date = new Date(parsed.year, parsed.month, parsed.day);
  return date.toLocaleDateString('nl-BE', { weekday: 'short' }).replace(/\.$/, '');
}

/**
 * Bouwt een maandag-eerste kalenderrooster (5 of 6 weken) voor een maand in lokale tijd.
 */
export function buildCalendarMonthCells(year, month) {
  const firstOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Maandag = 0, ..., Zondag = 6
  const leadDays = (firstOfMonth.getDay() + 6) % 7;
  const totalCells = Math.ceil((leadDays + daysInMonth) / 7) * 7;
  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(year, month, 1 - leadDays + i);
    cells.push({
      iso: formatLocalISO(dt),
      day: dt.getDate(),
      inMonth: dt.getMonth() === month && dt.getFullYear() === year,
      dayOfWeek: dt.getDay(),
    });
  }
  return cells;
}

// Schone start vanaf de eerstvolgende woensdag (alle tellers op nul, geen geschiedenis)
export function createSeedState() {
  const nextWed = getNextWednesdayISO();

  return {
    players: DEFAULT_PLAYERS.map((p) => ({ ...p })),
    matchdays: [
      {
        id: 'md-1',
        date: nextWed,
        label: `Woensdag ${formatDutchDate(nextWed)}`,
        status: 'open',
        attendingPlayerIds: [],
        rsvp: {},
      },
    ],
    matches: [],
    casualMatches: [],
    fantasyPicks: [],
    awards: [],
  };
}
