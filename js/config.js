// ============================================================
// Configuratie voor De Beekers (Woensdagavond Tennis & Fantasy)
// ============================================================
// Vul hier je eigen Supabase Project URL en Anon Key in zodra je
// een gratis project hebt aangemaakt op https://supabase.com.
//
// Laat beide leeg ("") om de app direct in LOKALE DEMO-MODUS te testen
// (alle gegevens worden dan in je browser opgeslagen).

export const CONFIG = {
  APP_NAME: 'DE BEEKERS',
  APP_SUBTITLE: 'Tussenstop Fantasy',
  APP_URL: 'https://vaneijgen.github.io/tennis/',
  SUPABASE_URL: 'https://hxmtzlmpuvrorkuliozf.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_GmQQf1nNCJBcrhUg6XpdBQ_8GspNDU3',

  // Fantasy instellingen
  FANTASY_BUDGET: 65,
  FANTASY_BUDGET_RATIO: 0.53,
  FANTASY_MAX_BUDGET: 150,
  FANTASY_MIN_SQUAD_SIZE: 2,
  FANTASY_MAX_SQUAD_SIZE: 4,
  FANTASY_SQUAD_SIZE: 4,
  CAPTAIN_MULTIPLIER: 2,
  DEFAULT_GUEST_POINTS: 10,

  // Web Push (maandagavond meldingen op Android & iOS PWA)
  VAPID_PUBLIC_KEY: 'BFdyW26Wxg4-77DlILu4zSTbf343yZowI_lFLvhOx2o4ldLf7L9kfOZAUFgK9cc3TUxowi9HR6prakGPrx3MJe0',
};

export function isDemoModeForced() {
  try {
    return typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === '1';
  } catch {
    return false;
  }
}

export function isSupabaseConfigured() {
  if (isDemoModeForced()) return false;
  return Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
}
