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
} = process.env;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.error('Ontbrekende secrets (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY).');
  process.exit(1);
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
  body: 'Speel je woensdag mee? Zet je op Aanwezig of Afwezig — bij 8 spelers start de loting!',
  url: APP_URL,
});

for (const sub of subs) {
  try {
    await webpush.sendNotification(
      {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      },
      payload
    );
  } catch (err) {
    console.warn(`Push mislukt voor ${sub.id}:`, err.statusCode || err.message);
    // Verwijder verlopen subscriptions (404 / 410)
    if (err.statusCode === 404 || err.statusCode === 410) {
      await fetch(`${SUPABASE_URL}/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(sub.id)}`, {
        method: 'DELETE',
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
      });
    }
  }
}

console.log('Klaar!');
