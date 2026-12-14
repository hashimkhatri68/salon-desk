// Emails the Salon24/7 platform admin about new activity: an app install, an owner
// starting to sign up, or a new salon. Called by the database (pg_net) after each new
// row in platform_events, with a shared secret only the database knows.
//
// Needs two Edge Function secrets, set in the Supabase dashboard:
//   BREVO_API_KEY  - a Brevo API key (free plan is enough)
//   ALERT_FROM     - the sender email you verified in Brevo
import { createClient } from 'npm:@supabase/supabase-js@2';

const ALERT_TO = 'hashimkhatri@hotmail.com';

const LABEL: Record<string, string> = {
  install: 'New app install',
  signup: 'New owner sign-up started',
  salon: 'New salon created',
};

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const secret = req.headers.get('x-alert-secret') ?? '';
  let id: number;
  try { id = Number((await req.json()).id); } catch { return new Response('Bad request', { status: 400 }); }
  if (!secret || !Number.isFinite(id)) return new Response('Bad request', { status: 400 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const load = async () => {
    const { data, error } = await admin.rpc('alert_event_for_email', { p_id: id, p_secret: secret });
    if (error) throw error;
    return data as null | { id: number; kind: string; created_at: string; emailed: boolean; info: Record<string, string> };
  };

  let ev;
  try { ev = await load(); } catch { return new Response('Forbidden', { status: 403 }); }
  if (!ev || ev.emailed) return new Response('Nothing to send');

  // The owner's name and the salon phone are saved a few seconds after the account or salon, so wait for them.
  if (ev.kind !== 'install') {
    await new Promise((r) => setTimeout(r, 8000));
    ev = (await load()) ?? ev;
  }

  const apiKey = Deno.env.get('BREVO_API_KEY');
  const from = Deno.env.get('ALERT_FROM');
  if (!apiKey || !from) return new Response('Email not set up yet', { status: 503 });

  const i = ev.info ?? {};
  const when = new Date(ev.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Qatar', dateStyle: 'medium', timeStyle: 'short' }) + ' (Qatar time)';
  const rows: [string, unknown][] = ev.kind === 'install'
    ? [['When', when], ['Device', i.platform === 'android' ? 'Android app' : i.platform === 'web' ? 'iPhone / web app' : i.platform], ['App version', i.version]]
    : [['When', when], ['Owner', i.owner], ['Email', i.email], ['Phone', i.phone], ['Salon', i.salon], ['Shop code', i.shop_code], ['Country', i.country]];
  const table = rows.filter(([, v]) => v).map(([k, v]) =>
    `<tr><td style="padding:6px 14px 6px 0;color:#6B7280">${esc(k)}</td><td style="padding:6px 0;color:#050F2E;font-weight:600">${esc(v)}</td></tr>`).join('');
  const subject = `Salon24/7: ${LABEL[ev.kind] ?? 'New activity'}${i.salon ? ` - ${i.salon}` : i.email ? ` - ${i.email}` : ''}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px">
    <div style="background:#050F2E;color:#D4A53C;padding:14px 18px;border-radius:10px 10px 0 0;font-weight:700;font-size:18px">Salon24/7</div>
    <div style="border:1px solid #E7DCC0;border-top:0;padding:18px;border-radius:0 0 10px 10px">
      <div style="font-size:17px;font-weight:700;color:#050F2E;margin-bottom:10px">${esc(LABEL[ev.kind] ?? 'New activity')}</div>
      <table style="font-size:14px;border-collapse:collapse">${table}</table>
      <div style="margin-top:16px;font-size:12px;color:#6B7280">See every event in the admin panel under Activity log.</div>
    </div></div>`;

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'Salon24/7', email: from }, to: [{ email: ALERT_TO }], subject, htmlContent: html }),
  });
  if (!res.ok) return new Response(`Email failed: ${res.status} ${await res.text()}`, { status: 502 });
  await admin.rpc('alert_event_emailed', { p_id: id, p_secret: secret });
  return new Response('Sent');
});
