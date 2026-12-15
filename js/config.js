// ============================================================
// Configuratie voor De Beekers (Woensdagavond Tennis & Fantasy)
// ============================================================
// Vul hier je eigen Supabase Project URL en Anon Key in zodra je
// een gratis project hebt aangemaakt op https://supabase.com.
//
// Laat beide leeg ("") om de app direct in LOKALE DEMO-MODUS te testen
// (alle gegevens worden dan in je browser opgeslagen).

export const CONFIG = {
  APP_NAME: 'TENNIS OP WOENSDAG',
  APP_SUBTITLE: 'Tussenstop Fantasy',
  SUPABASE_URL: 'https://hxmtzlmpuvrorkuliozf.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_GmQQf1nNCJBcrhUg6XpdBQ_8GspNDU3',

  // Fantasy instellingen
  FANTASY_BUDGET: 65,
  FANTASY_SQUAD_SIZE: 4,
  CAPTAIN_MULTIPLIER: 2,
  DEFAULT_GUEST_POINTS: 10,
};

export function isSupabaseConfigured() {
  return Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
}
