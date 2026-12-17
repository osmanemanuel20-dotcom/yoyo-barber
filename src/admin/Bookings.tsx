import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { addDays, dateKey, fmtDate, fmtTime, localToIso } from '../lib/time';
import type { Booking, BookingStatus, Service, VisitType } from '../lib/types';

type Range = 'azi' | 'maine' | 'saptamana' | 'viitoare' | 'trecute';

const STATUS: Record<BookingStatus, string> = {
  pending: 'De confirmat',
  confirmed: 'Confirmată',
  cancelled: 'Anulată',
  completed: 'Gata',
  no_show: 'Nu a venit',
};

function rangeBounds(r: Range): [string, string, boolean] {
  const today = dateKey(new Date());
  const at = (k: string) => localToIso(k, '00:00');
  switch (r) {
    case 'azi': return [at(today), at(addDays(today, 1)), true];
    case 'maine': return [at(addDays(today, 1)), at(addDays(today, 2)), true];
    case 'saptamana': return [at(today), at(addDays(today, 7)), true];
    case 'viitoare': return [new Date().toISOString(), at(addDays(today, 365)), true];
    case 'trecute': return [at(addDays(today, -60)), new Date().toISOString(), false];
  }
}

export default function Bookings() {
  const [range, setRange] = useState<Range>('azi');
  const [list, setList] = useState<Booking[] | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [editing, setEditing] = useState<Partial<Booking> | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);

  const load = useCallback(async () => {
    const [from, to, asc] = rangeBounds(range);
    const { data } = await supabase!
      .from('bookings').select('*')
      .gte('starts_at', from).lt('starts_at', to)
      .order('starts_at', { ascending: asc });
    setList((data as Booking[]) ?? []);
  }, [range]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    supabase!.from('services').select('*').order('sort').then(({ data }) => setServices((data as Service[]) ?? []));
  }, []);

  // programări noi în timp real
  useEffect(() => {
    const ch = supabase!
      .channel('bookings-live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'bookings' }, (p) => {
        const b = p.new as Booking;
        if (b.source === 'online') {
          const text = `Programare nouă: ${b.client_name} – ${fmtDate(b.starts_at)}, ${fmtTime(b.starts_at)}`;
          setToast(text);
          try {
            if ('Notification' in window && Notification.permission === 'granted') new Notification('yoyo', { body: text });
            navigator.vibrate?.(200);
          } catch { /* ignorăm */ }
        }
        load();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bookings' }, () => load())
      .subscribe();
    return () => { supabase!.removeChannel(ch); };
  }, [load]);

  const shown = useMemo(
    () => (list ?? []).filter((b) => showCancelled || b.status !== 'cancelled'),
    [list, showCancelled],
  );
  const groups = useMemo(() => {
    const m = new Map<string, Booking[]>();
    shown.forEach((b) => {
      const k = dateKey(new Date(b.starts_at));
      m.set(k, [...(m.get(k) ?? []), b]);
    });
    return [...m.entries()];
  }, [shown]);

  async function setStatus(b: Booking, status: BookingStatus) {
    if (status === 'cancelled' && !window.confirm(`Anulezi programarea lui ${b.client_name}?`)) return;
    const { error } = await supabase!.from('bookings').update({ status }).eq('id', b.id);
    if (error) setToast('Nu s-a salvat: ' + error.message);
    load();
  }

  const notifAsk = 'Notification' in window && Notification.permission === 'default';

  return (
    <div>
      <div className="adm-head">
        <h1 className="display">Programări</h1>
        <button className="btn-neon btn-neon--sm" onClick={() => setEditing({ visit_type: 'acasa', status: 'confirmed' })}>+ Adaugă</button>
      </div>

      {notifAsk && (
        <button className="adm-banner" onClick={() => Notification.requestPermission().then(() => setToast('Gata.'))}>
          Activează notificările ca să știi imediat când se programează cineva →
        </button>
      )}

      <div className="tabs" role="tablist">
        {([['azi', 'Azi'], ['maine', 'Mâine'], ['saptamana', '7 zile'], ['viitoare', 'Toate'], ['trecute', 'Trecute']] as [Range, string][]).map(([k, t]) => (
          <button key={k} role="tab" aria-selected={range === k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{t}</button>
        ))}
      </div>
      <label className="adm-check"><input type="checkbox" checked={showCancelled} onChange={(e) => setShowCancelled(e.target.checked)} /> arată și anulate</label>

      {list === null && <p className="muted">Se încarcă…</p>}
      {list && groups.length === 0 && <p className="muted adm-empty">Nicio programare aici.</p>}

      {groups.map(([day, items]) => (
        <section key={day} className="adm-day">
          <h2>{fmtDate(items[0].starts_at)}</h2>
          {items.map((b) => (
            <article key={b.id} className={`bcard bcard--${b.status}`}>
              <div className="bcard__time">
                <strong>{fmtTime(b.starts_at)}</strong>
                <span>{fmtTime(b.ends_at)}</span>
              </div>
              <div className="bcard__body">
                <div className="bcard__row">
                  <strong>{b.client_name}</strong>
                  <span className={`chip chip--${b.status}`}>{STATUS[b.status]}</span>
                </div>
                <div className="bcard__meta">
                  {b.service_name} · {b.visit_type === 'deplasare' ? '🚗 deplasare' : '🏠 la Yoyo'}
                  {b.source === 'manual' && ' · adăugată de tine'}
                </div>
                {b.client_address && <div className="bcard__addr">📍 {b.client_address}</div>}
                {b.note && <div className="bcard__note">„{b.note}”</div>}
                <div className="bcard__actions">
                  <a href={`tel:${b.client_phone.replace(/\s/g, '')}`}>Sună</a>
                  <a href={`https://wa.me/${b.client_phone.replace(/\D/g, '').replace(/^0/, '40')}`} target="_blank" rel="noreferrer">WhatsApp</a>
                  {b.client_address && (
                    <a href={`https://maps.google.com/?q=${encodeURIComponent(b.client_address)}`} target="_blank" rel="noreferrer">Hartă</a>
                  )}
                  {b.status === 'pending' && <button onClick={() => setStatus(b, 'confirmed')}>Confirmă</button>}
                  {(b.status === 'confirmed' || b.status === 'pending') && (
                    <>
                      <button onClick={() => setStatus(b, 'completed')}>Gata</button>
                      <button onClick={() => setStatus(b, 'no_show')}>Nu a venit</button>
                      <button onClick={() => setEditing(b)}>Mută</button>
                      <button className="danger" onClick={() => setStatus(b, 'cancelled')}>Anulează</button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </section>
      ))}

      {editing && (
        <EditBooking
          initial={editing}
          services={services}
          onClose={() => setEditing(null)}
          onSaved={(m) => { setEditing(null); setToast(m); load(); }}
        />
      )}
      {toast && <div className="toast" role="status" onClick={() => setToast(null)}>{toast}</div>}
    </div>
  );
}

function EditBooking({ initial, services, onClose, onSaved }: {
  initial: Partial<Booking>;
  services: Service[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const start = initial.starts_at ? new Date(initial.starts_at) : null;
  const firstSvc = services.find((s) => s.id === initial.service_id) ?? services[0];
  const [f, setF] = useState({
    service_id: initial.service_id ?? firstSvc?.id ?? '',
    day: start ? dateKey(start) : dateKey(new Date()),
    time: start ? fmtTime(start.toISOString()) : '10:00',
    duration: initial.starts_at && initial.ends_at
      ? Math.round((+new Date(initial.ends_at) - +new Date(initial.starts_at)) / 60000)
      : firstSvc?.duration_min ?? 30,
    name: initial.client_name ?? '',
    phone: initial.client_phone ?? '',
    note: initial.note ?? '',
    visit: (initial.visit_type ?? 'acasa') as VisitType,
    address: initial.client_address ?? '',
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await supabase!.rpc('admin_save_booking', {
      p_id: initial.id ?? null,
      p_service: f.service_id || null,
      p_starts_at: localToIso(f.day, f.time),
      p_duration_min: f.duration,
      p_name: f.name,
      p_phone: f.phone,
      p_note: f.note || null,
      p_status: initial.status === 'pending' ? 'pending' : 'confirmed',
      p_visit: f.visit,
      p_address: f.visit === 'deplasare' ? f.address : null,
    });
    setBusy(false);
    if (error) {
      setErr(error.message.includes('OVERLAP') ? 'Se suprapune cu altă programare.' : 'Nu s-a salvat. Verifică numele (min. 2 litere) și telefonul.');
      return;
    }
    onSaved(initial.id ? 'Programare mutată.' : 'Programare adăugată.');
  }

  return (
    <div className="modal" role="dialog" aria-label="Programare" onClick={onClose}>
      <form className="modal__box" onSubmit={save} onClick={(e) => e.stopPropagation()}>
        <h2 className="display">{initial.id ? 'Mută programarea' : 'Programare nouă'}</h2>
        <label className="field"><span>Serviciu</span>
          <select className="input" value={f.service_id} onChange={(e) => {
            const s = services.find((x) => x.id === e.target.value);
            setF({ ...f, service_id: e.target.value, duration: s?.duration_min ?? f.duration });
          }}>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <div className="grid2">
          <label className="field"><span>Zi</span><input className="input" type="date" required value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} /></label>
          <label className="field"><span>Ora</span><input className="input" type="time" required step={300} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
        </div>
        <label className="field"><span>Durată (minute)</span><input className="input" type="number" min={5} max={480} step={5} required value={f.duration} onChange={(e) => setF({ ...f, duration: Number(e.target.value) })} /></label>
        <div className="grid2">
          <label className="field"><span>Nume</span><input className="input" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="field"><span>Telefon</span><input className="input" type="tel" required minLength={6} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        </div>
        <div className="seg">
          <button type="button" className={f.visit === 'acasa' ? 'on' : ''} onClick={() => setF({ ...f, visit: 'acasa' })}>La mine</button>
          <button type="button" className={f.visit === 'deplasare' ? 'on' : ''} onClick={() => setF({ ...f, visit: 'deplasare' })}>Deplasare</button>
        </div>
        {f.visit === 'deplasare' && (
          <label className="field"><span>Adresa clientului</span><input className="input" required value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
        )}
        <label className="field"><span>Notă</span><input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        {err && <p className="error" role="alert">{err}</p>}
        <div className="modal__actions">
          <button type="button" className="btn-ghost" onClick={onClose}>Renunță</button>
          <button className="btn-neon" disabled={busy}>{busy ? 'Se salvează…' : 'Salvează'}</button>
        </div>
      </form>
    </div>
  );
}
