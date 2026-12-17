// Trimite mailul de confirmare clientului și anunță frizerul.
// Secrete necesare: RESEND_API_KEY, FROM_EMAIL, SITE_URL
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TZ = 'Europe/Bucharest';
const fmt = (iso: string) =>
  new Intl.DateTimeFormat('ro-RO', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

async function send(to: string, subject: string, html: string) {
  const key = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('FROM_EMAIL');
  if (!key || !from) return;
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html }),
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { token } = await req.json();
    if (typeof token !== 'string' || !/^[0-9a-f-]{36}$/i.test(token)) return new Response('bad', { status: 400, headers: cors });

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    // doar programări noi, o singură dată
    const { data: b } = await db.from('bookings').select('*')
      .eq('cancel_token', token).is('notified_at', null)
      .gte('created_at', new Date(Date.now() - 15 * 60_000).toISOString())
      .maybeSingle();
    if (!b) return new Response('ok', { headers: cors });
    await db.from('bookings').update({ notified_at: new Date().toISOString() }).eq('id', b.id);

    const { data: s } = await db.from('settings').select('*').eq('id', 1).single();
    const { data: p } = await db.from('settings_private').select('private_address').eq('id', 1).single();
    const site = Deno.env.get('SITE_URL') ?? '';
    const name = s?.display_name ?? 'Yoyo';
    const when = fmt(b.starts_at);
    const where = b.visit_type === 'deplasare'
      ? `Vine ${esc(name)} la tine: ${esc(b.client_address ?? '')}`
      : b.status === 'confirmed' && (p?.private_address || s?.address)
        ? `La ${esc(name)}: ${esc(p?.private_address || s?.address)}`
        : `La ${esc(name)} (adresa după confirmare)`;
    const manage = `${site}/p/${b.cancel_token}`;

    if (b.client_email) {
      await send(
        b.client_email,
        b.status === 'confirmed' ? `Ești programat la ${name} – ${when}` : `Cerere de programare la ${name}`,
        `<div style="font-family:Arial,sans-serif;font-size:16px;color:#111">
          <h2 style="margin:0 0 12px">${b.status === 'confirmed' ? 'Te aștept în scaun!' : 'Am primit cererea ta'}</h2>
          <p><b>${esc(b.service_name)}</b><br>${when}<br>${where}</p>
          <p><a href="${manage}" style="color:#ff3fb4">Vezi sau anulează programarea</a></p>
        </div>`,
      );
    }
    if (s?.notify_email) {
      await send(
        s.notify_email,
        `Programare nouă: ${b.client_name} – ${when}`,
        `<div style="font-family:Arial,sans-serif;font-size:16px">
          <p><b>${esc(b.client_name)}</b> · <a href="tel:${esc(b.client_phone)}">${esc(b.client_phone)}</a></p>
          <p>${esc(b.service_name)}<br>${when}<br>${b.visit_type === 'deplasare' ? 'DEPLASARE: ' + esc(b.client_address ?? '') : 'La tine'}</p>
          ${b.note ? `<p>„${esc(b.note)}”</p>` : ''}
          <p><a href="${site}/admin">Deschide adminul</a></p>
        </div>`,
      );
    }
    return new Response('ok', { headers: cors });
  } catch {
    return new Response('err', { status: 500, headers: cors });
  }
});
