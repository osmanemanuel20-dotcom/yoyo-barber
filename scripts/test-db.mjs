import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'fs';
const db = new PGlite();
await db.exec(`
create schema auth; create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
create role anon; create role authenticated;
create schema storage; create table storage.buckets(id text primary key, name text, public bool);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create publication supabase_realtime;`);
await db.exec(readFileSync(new URL('../supabase/migrations/0001_init.sql', import.meta.url), 'utf8'));
const q = async (s, p) => (await db.query(s, p)).rows;
let ok = 0, fail = 0;
const t = (name, cond) => { cond ? ok++ : fail++; console.log(cond ? 'OK  ' : 'FAIL', name); };

// program: toată săptămâna 10-14 și 15-19
for (let d = 0; d < 7; d++) await q(`insert into working_hours(weekday,start_time,end_time) values ($1,'10:00','14:00'),($1,'15:00','19:00')`, [d]);
const [svc] = await q(`insert into services(name,duration_min,price) values ('Tuns',45,60) returning id`);
const [{ d }] = await q(`select ((now() at time zone 'Europe/Bucharest')::date + 3) as d`);
const day = d.toISOString().slice(0,10);

const slots = (await q(`select a from get_availability($1,$2) a`, [svc.id, day])).map(r => r.a);
t('are sloturi', slots.length > 0);
const lastMorning = slots.filter(s => new Date(s).toLocaleTimeString('ro-RO',{timeZone:'Europe/Bucharest',hour:'2-digit',minute:'2-digit'}) <= '13:15').pop();
t('ultimul slot dimineața 13:15 (pauza respectată)', new Date(lastMorning).toLocaleTimeString('ro-RO',{timeZone:'Europe/Bucharest',hour:'2-digit',minute:'2-digit'}) === '13:15');
t('niciun slot în pauză', !slots.some(s => { const h = new Date(s).toLocaleTimeString('ro-RO',{timeZone:'Europe/Bucharest',hour:'2-digit',minute:'2-digit'}); return h > '13:15' && h < '15:00'; }));

const first = slots[0];
const [b] = await q(`select * from create_booking($1,$2,'Ion Pop','0722000000','ion@ex.ro')`, [svc.id, first]);
t('rezervare creată confirmată', b.status === 'confirmed');
let err = null; try { await q(`select * from create_booking($1,$2,'Alt','0722000001')`, [svc.id, first]); } catch (e) { err = e.message; }
t('dublă rezervare blocată', err?.includes('SLOT_TAKEN'));
const slots2 = (await q(`select a from get_availability($1,$2) a`, [svc.id, day])).map(r => +r.a);
t('suprapuneri dispărute (10:00-10:30 ocupate)', !slots2.includes(+first) && !slots2.includes(+first + 30*60e3) && slots2.includes(+first + 45*60e3));

err = null; try { await q(`select * from create_booking($1, now() + interval '10 minutes','X','0722000002')`, [svc.id]); } catch (e) { err = e.message; }
t('prea devreme blocat', err?.includes('SLOT_TAKEN'));

const [info] = await q(`select * from get_booking_by_token($1)`, [b.cancel_token]);
t('link client funcționează', info.client_name === 'Ion Pop' && info.can_cancel === true);
const [{ cancel_booking_by_token: c }] = await q(`select cancel_booking_by_token($1)`, [b.cancel_token]);
t('anulare din link', c === true);
const slots3 = (await q(`select a from get_availability($1,$2) a`, [svc.id, day])).map(r => +r.a);
t('slotul se eliberează după anulare', slots3.includes(+first));

await q(`insert into time_off(starts_at, ends_at) values ($1::date::timestamp at time zone 'Europe/Bucharest', ($1::date+1)::timestamp at time zone 'Europe/Bucharest')`, [day]);
t('zi liberă = fără sloturi', (await q(`select a from get_availability($1,$2) a`, [svc.id, day])).length === 0);
const open = (await q(`select get_open_days($1, current_date, current_date + 6) as d`, [svc.id])).map(r => r.d.toISOString().slice(0,10));
t('zile deschise exclud ziua liberă', !open.includes(day) && open.length >= 4);

const [{ d: d2 }] = await q(`select ((now() at time zone 'Europe/Bucharest')::date + 4) as d`);
const day2 = d2.toISOString().slice(0,10);
const s4 = (await q(`select a from get_availability($1,$2,'deplasare') a`, [svc.id, day2]))[0].a;
err = null; try { await q(`select * from create_booking($1,$2,'Yan','0722000003')`.replace(")", ",null,null,null,'deplasare')"), [svc.id, s4]); } catch (e) { err = e.message; }
t('deplasare cere adresa', err?.includes('ADDRESS_REQUIRED'));
const [dep] = await q(`select * from create_booking($1,$2,'Yan','0722000003',null,'Str. X 1',null,'deplasare')`, [svc.id, s4]);
t('rezervare deplasare', dep.status === 'confirmed');
const acasaSlots = (await q(`select a from get_availability($1,$2,'acasa') a`, [svc.id, day2])).map(r => +r.a);
// deplasare 45 min + 30 drum după → următorul loc acasă abia după 75 min
t('timp de drum blocat după deplasare', !acasaSlots.includes(+s4 + 60*60e3) && acasaSlots.includes(+s4 + 75*60e3));
const depSlots = (await q(`select a from get_availability($1,$2,'deplasare') a`, [svc.id, day2])).map(r => +r.a);
t('altă deplasare: drum dublu', !depSlots.includes(+s4 + 90*60e3) && depSlots.includes(+s4 + 105*60e3));
const [inf2] = await q(`select * from get_booking_by_token($1)`, [dep.cancel_token]);
t('adresa lui Yoyo nu apare la deplasare', inf2.address === null);
await q(`update settings set offers_travel=false`);
t('deplasări oprite = fără sloturi', (await q(`select a from get_availability($1,$2,'deplasare') a`, [svc.id, day2])).length === 0);
const s5 = acasaSlots[acasaSlots.length-1];
err = null; try { await q(`select admin_save_booking(null,$1,$2,30,'Zed','0700000000')`, [svc.id, s5]); } catch (e) { err = e.message; }
t('admin fără login blocat', err?.includes('NOT_ADMIN'));
const uid = '11111111-1111-1111-1111-111111111111';
await q(`insert into admins values ($1)`, [uid]); await q(`select set_config('app.uid',$1,false)`, [uid]);
await q(`select admin_save_booking(null,$1,$2,30,'Zed','0700000000')`, [svc.id, s5]);
err = null; try { await q(`select admin_save_booking(null,$1,$2,30,'Wil','0700000001')`, [svc.id, s5]); } catch (e) { err = e.message; }
t('admin: suprapunere blocată', err?.includes('OVERLAP'));

console.log(`\n${ok} ok, ${fail} fail`); process.exit(fail ? 1 : 0);
