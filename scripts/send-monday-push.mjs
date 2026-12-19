// Verstuurt elke maandagavond een Web Push herinnering naar alle ingeschreven spelers
// (werkt op Android én iOS 16.4+ wanneer de app op het beginscherm staat).
import webpush from 'web-push';

const {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY,
  VAPID_SUBJECT = 'mailto:tennis@debeekers.local',
  APP_URL = 'https://vaneijgen.github.io/tennis/',
  TIMEZONE = 'Europe/Brussels',
  TARGET_LOCAL_HOUR = '19',
  FORCE_SEND = 'false',
} = process.env;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.error('Ontbrekende secrets (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY).');
  process.exit(1);
}

// DST-veilige guard: cron draait om 17:00 en 18:00 UTC; verstuur enkel wanneer het
// effectief 19:00 lokale tijd (Europe/Brussels) is, tenzij handmatig geforceerd.
if (FORCE_SEND !== 'true') {
  const localHour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TIMEZONE,
      hour: '2-digit',
      hour12: false,
    }).format(new Date())
  );
  if (localHour !== Number(TARGET_LOCAL_HOUR)) {
    console.log(`Sla over: lokale tijd in ${TIMEZONE} is ${localHour}:00 (doel: ${TARGET_LOCAL_HOUR}:00).`);
    process.exit(0);
  }
}

if (/\.local$/i.test(VAPID_SUBJECT)) {
  console.warn(`Waarschuwing: VAPID_SUBJECT (${VAPID_SUBJECT}) gebruikt .local — stel een geldig contact-e-mailadres in via GitHub Secret VAPID_SUBJECT.`);
}

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const res = await fetch(`${SUPABASE_URL}/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth`, {
  headers: {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
  },
});

if (!res.ok) {
  console.error('Kon push_subscriptions niet ophalen:', res.status, await res.text());
  process.exit(1);
}

const subs = await res.json();
console.log(`Verstuur maandag-herinnering naar ${subs.length} toestel(len)...`);

const payload = JSON.stringify({
  title: 'TENNIS OP WOENSDAG',
  body: 'Speel je woensdag mee? Zet je op Aanwezig of Afwezig — Fantasy sluit woensdag om 20:00!',
  url: APP_URL,
});

let sent = 0;
let failed = 0;
let removed = 0;

for (const sub of subs) {
  if (typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) {
    failed += 1;
    console.warn(`Ongeldige push-endpoint overgeslagen voor ${sub.id}`);
    continue;
  }
  try {
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      payload
    );
    sent += 1;
  } catch (err) {
    failed += 1;
    console.warn(`Push mislukt voor ${sub.id}:`, err.statusCode || err.message);
    // Verwijder verlopen subscriptions (404 / 410)
    if (err.statusCode === 404 || err.statusCode === 410) {
      const delRes = await fetch(
        `${SUPABASE_URL}/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(sub.id)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          },
        }
      );
      if (delRes.ok) removed += 1;
    }
  }
}

console.log(`Klaar! Verzonden: ${sent}, Mislukt: ${failed}, Opgeruimd: ${removed}`);
if (subs.length > 0 && sent === 0) {
  console.error('Geen enkele pushmelding kon worden verzonden.');
  process.exit(1);
}
