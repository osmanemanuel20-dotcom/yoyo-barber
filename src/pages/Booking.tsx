import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useSite } from '../lib/useSite';
import { addDays, dateKey, fmtDate, fmtDayKey, fmtDuration, fmtPrice, fmtTime, icsFile } from '../lib/time';
import type { Service, VisitType } from '../lib/types';
import './booking.css';

interface Result {
  id: string;
  cancel_token: string;
  status: string;
  starts_at: string;
  ends_at: string;
  service_name: string;
}

const ERRORS: Record<string, string> = {
  SLOT_TAKEN: 'Ora asta tocmai a fost luată. Alege alta, te rog.',
  ADDRESS_REQUIRED: 'Pentru deplasare avem nevoie de adresa ta.',
  SERVICE_NOT_FOUND: 'Serviciul nu mai e disponibil.',
};

function friendly(msg: string): string {
  const key = Object.keys(ERRORS).find((k) => msg.includes(k));
  if (key) return ERRORS[key];
  if (/check constraint.*phone/i.test(msg)) return 'Numărul de telefon pare greșit.';
  if (/check constraint.*email/i.test(msg)) return 'Adresa de email pare greșită.';
  if (/check constraint.*name/i.test(msg)) return 'Scrie-ți numele (minim 2 litere).';
  return 'Ceva n-a mers. Încearcă din nou în câteva secunde.';
}

export default function Booking() {
  const site = useSite();
  const s = site.settings;
  const [params] = useSearchParams();

  const [service, setService] = useState<Service | null>(null);
  const [visit, setVisit] = useState<VisitType | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);

  const [openDays, setOpenDays] = useState<Set<string> | null>(null);
  const [slots, setSlots] = useState<string[] | null>(null);

  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', note: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Result | null>(null);

  const visitOptions = useMemo<VisitType[]>(() => {
    const o: VisitType[] = [];
    if (s?.offers_home ?? true) o.push('acasa');
    if (s?.offers_travel ?? true) o.push('deplasare');
    return o;
  }, [s]);

  // preselectare din link (?s=serviciu)
  useEffect(() => {
    const id = params.get('s');
    if (id && !service) {
      const found = site.services.find((x) => x.id === id);
      if (found) setService(found);
    }
  }, [params, site.services, service]);

  useEffect(() => {
    if (visitOptions.length === 1) setVisit(visitOptions[0]);
  }, [visitOptions]);

  const days = useMemo(() => {
    const today = dateKey(new Date());
    const n = Math.min(s?.max_days_ahead ?? 30, 45);
    return Array.from({ length: n + 1 }, (_, i) => addDays(today, i));
  }, [s]);

  // zile libere
  useEffect(() => {
    if (!supabase || !service || !visit) return;
    setOpenDays(null);
    supabase
      .rpc('get_open_days', { p_service: service.id, p_from: days[0], p_to: days[days.length - 1], p_visit: visit })
      .then(({ data, error }) => {
        if (error) return setError(friendly(error.message));
        const set = new Set<string>((data as string[]) ?? []);
        setOpenDays(set);
        setDay((d) => (d && set.has(d) ? d : days.find((x) => set.has(x)) ?? null));
      });
  }, [service, visit, days]);

  // ore libere în ziua aleasă
  useEffect(() => {
    if (!supabase || !service || !visit || !day) return;
    setSlots(null);
    setSlot(null);
    supabase.rpc('get_availability', { p_service: service.id, p_date: day, p_visit: visit }).then(({ data, error }) => {
      if (error) return setError(friendly(error.message));
      setSlots(((data as string[]) ?? []).map((x) => new Date(x).toISOString()));
    });
  }, [service, visit, day]);

  const fee = visit === 'deplasare' ? s?.travel_fee ?? null : null;
  const total = service?.price != null ? Number(service.price) + (fee ?? 0) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !service || !visit || !slot) return;
    setSending(true);
    setError(null);
    const { data, error } = await supabase.rpc('create_booking', {
      p_service: service.id,
      p_starts_at: slot,
      p_name: form.name,
      p_phone: form.phone,
      p_email: form.email || null,
      p_address: visit === 'deplasare' ? form.address : null,
      p_note: form.note || null,
      p_visit: visit,
    });
    setSending(false);
    if (error) {
      setError(friendly(error.message));
      if (error.message.includes('SLOT_TAKEN')) setDay((d) => d && d); // reîncarcă orele
      return;
    }
    const r = (data as Result[])[0];
    setDone(r);
    // mailuri de confirmare (dacă sunt configurate)
    supabase.functions.invoke('booking-notify', { body: { token: r.cancel_token } }).catch(() => {});
  }

  if (!site.connected) {
    return (
      <Shell>
        <p className="notice">Programările online se activează în curând. Până atunci, scrie-i lui {s?.display_name ?? 'Yoyo'} pe Instagram.</p>
      </Shell>
    );
  }

  if (done) {
    const manage = `${window.location.origin}/p/${done.cancel_token}`;
    return (
      <Shell>
        <div className="done">
          <p className="script done__script">{done.status === 'confirmed' ? 'ești programat' : 'cerere trimisă'}</p>
          <div className="ticket">
            <div><span>Serviciu</span><strong>{done.service_name}</strong></div>
            <div><span>Când</span><strong>{fmtDate(done.starts_at)}, {fmtTime(done.starts_at)}</strong></div>
            <div><span>Unde</span><strong>{visit === 'deplasare' ? `La tine: ${form.address}` : `La ${s?.display_name ?? 'Yoyo'}`}</strong></div>
            {total != null && <div><span>Total</span><strong>{fmtPrice(total)}</strong></div>}
          </div>
          {done.status !== 'confirmed' && <p className="muted">Primești confirmarea după ce {s?.display_name ?? 'Yoyo'} o aprobă.</p>}
          <p className="muted">
            Păstrează linkul de mai jos. De acolo vezi programarea{visit === 'acasa' ? ' și adresa' : ''} și o poți anula.
          </p>
          <a className="manage-link" href={manage}>{manage}</a>
          <div className="done__actions">
            <a className="btn-neon" href={icsFile(`${done.service_name} – ${s?.display_name ?? 'Yoyo'}`, done.starts_at, done.ends_at, visit === 'deplasare' ? form.address : null)} download="programare-yoyo.ics">
              Adaugă în calendar
            </a>
            <Link to="/" className="btn-ghost">Înapoi pe site</Link>
          </div>
        </div>
      </Shell>
    );
  }

  const step = !service ? 1 : !visit ? 2 : !slot ? 3 : 4;

  return (
    <Shell>
      <ol className="steps" aria-label="Pași">
        {['Serviciu', 'Unde', 'Când', 'Datele tale'].map((t, i) => (
          <li key={t} className={step === i + 1 ? 'on' : step > i + 1 ? 'ok' : ''}>{t}</li>
        ))}
      </ol>

      {/* 1. serviciu */}
      <section className="bk-block">
        <h2 className="bk-h">1. Ce faci?</h2>
        {site.services.length === 0 && (
          site.ready ? (
            <div className="bk-empty">
              <p>Programările online pornesc în curând.</p>
              <p className="muted">Până atunci, scrie-i lui {s?.display_name ?? 'Yoyo'} pe Instagram.</p>
              {s?.instagram && (
                <a className="btn-neon" href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noreferrer">Instagram</a>
              )}
              <Link to="/" className="btn-ghost">Înapoi pe site</Link>
            </div>
          ) : <p className="muted">Se încarcă…</p>
        )}
        <div className="choices">
          {site.services.map((sv) => (
            <button
              key={sv.id}
              className={`choice ${service?.id === sv.id ? 'is-on' : ''}`}
              onClick={() => { setService(sv); setSlot(null); }}
              aria-pressed={service?.id === sv.id}
            >
              <strong>{sv.name}</strong>
              <span>{fmtDuration(sv.duration_min)} · {fmtPrice(sv.price, sv.price_note)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 2. unde */}
      {service && visitOptions.length > 1 && (
        <section className="bk-block">
          <h2 className="bk-h">2. Unde?</h2>
          <div className="choices choices--2">
            <button className={`choice ${visit === 'acasa' ? 'is-on' : ''}`} onClick={() => { setVisit('acasa'); setSlot(null); }} aria-pressed={visit === 'acasa'}>
              <strong>Vin eu la {s?.display_name ?? 'Yoyo'}</strong>
              <span>{s?.area_public ? `Zona ${s.area_public} · ` : ''}adresa după confirmare</span>
            </button>
            <button className={`choice ${visit === 'deplasare' ? 'is-on' : ''}`} onClick={() => { setVisit('deplasare'); setSlot(null); }} aria-pressed={visit === 'deplasare'}>
              <strong>Să vină la mine</strong>
              <span>{s?.travel_fee != null ? `+ ${fmtPrice(s.travel_fee)} deplasare` : 'cu taxă de deplasare'}{s?.travel_area ? ` · ${s.travel_area}` : ''}</span>
            </button>
          </div>
        </section>
      )}

      {/* 3. zi + oră */}
      {service && visit && (
        <section className="bk-block">
          <h2 className="bk-h">3. Când?</h2>
          {openDays === null ? (
            <p className="muted">Caut zilele libere…</p>
          ) : openDays.size === 0 ? (
            <p className="muted">Nu mai sunt locuri libere în perioada asta.</p>
          ) : (
            <>
              <div className="days" role="listbox" aria-label="Alege ziua">
                {days.map((d) => {
                  const f = fmtDayKey(d);
                  const open = openDays.has(d);
                  return (
                    <button
                      key={d}
                      role="option"
                      aria-selected={day === d}
                      disabled={!open}
                      className={`day ${day === d ? 'is-on' : ''}`}
                      onClick={() => setDay(d)}
                    >
                      <span>{f.wd}</span>
                      <strong>{f.day}</strong>
                      <span>{f.month}</span>
                    </button>
                  );
                })}
              </div>
              {day && (
                <div className="slots" role="listbox" aria-label="Alege ora">
                  {slots === null && <p className="muted">Se încarcă orele…</p>}
                  {slots?.length === 0 && <p className="muted">Ziua asta s-a umplut. Alege alta.</p>}
                  {slots?.map((x) => (
                    <button key={x} role="option" aria-selected={slot === x} className={`slot ${slot === x ? 'is-on' : ''}`} onClick={() => setSlot(x)}>
                      {fmtTime(x)}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* 4. date */}
      {slot && service && visit && (
        <form className="bk-block bk-form" onSubmit={submit}>
          <h2 className="bk-h">4. Datele tale</h2>
          <label className="field"><span>Nume</span>
            <input className="input" required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="field"><span>Telefon</span>
            <input className="input" required type="tel" inputMode="tel" minLength={6} maxLength={20} autoComplete="tel" pattern="[0-9 +().-]{6,20}" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label className="field"><span>Email (opțional, pentru confirmare și reminder)</span>
            <input className="input" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          {visit === 'deplasare' && (
            <label className="field"><span>Adresa unde vine {s?.display_name ?? 'Yoyo'}</span>
              <textarea className="input" required minLength={5} autoComplete="street-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </label>
          )}
          <label className="field"><span>Mesaj (opțional)</span>
            <textarea className="input" maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>

          <div className="ticket">
            <div><span>{service.name}</span><strong>{fmtPrice(service.price, service.price_note)}</strong></div>
            {visit === 'deplasare' && fee != null && <div><span>Deplasare</span><strong>{fmtPrice(fee)}</strong></div>}
            <div><span>{fmtDate(slot)}</span><strong>{fmtTime(slot)}</strong></div>
            {total != null && visit === 'deplasare' && <div className="ticket__total"><span>Total</span><strong>{fmtPrice(total)}</strong></div>}
          </div>

          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn-neon bk-submit" disabled={sending}>{sending ? 'Se trimite…' : 'Confirmă programarea'}</button>
        </form>
      )}
      {error && !slot && <p className="error" role="alert">{error}</p>}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bk">
      <header className="bk-top">
        <Link to="/" className="bk-back" aria-label="Înapoi pe site">← Înapoi</Link>
        <span className="display bk-title">Programare</span>
        <Link to="/" className="bk-logo script" aria-label="Acasă">yoyo</Link>
      </header>
      <main className="bk-main">{children}</main>
    </div>
  );
}
