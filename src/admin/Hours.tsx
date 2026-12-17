import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { WEEKDAYS, fmtDate, fmtTime, localToIso } from '../lib/time';
import type { TimeOff } from '../lib/types';

interface Row { weekday: number; start_time: string; end_time: string }
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function Hours() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [off, setOff] = useState<TimeOff[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [newOff, setNewOff] = useState({ from: '', fromT: '00:00', to: '', toT: '23:59', note: '' });

  const load = () => {
    supabase!.from('working_hours').select('weekday,start_time,end_time').order('start_time').then(({ data }) =>
      setRows(((data as Row[]) ?? []).map((r) => ({ ...r, start_time: r.start_time.slice(0, 5), end_time: r.end_time.slice(0, 5) }))));
    supabase!.from('time_off').select('*').gte('ends_at', new Date().toISOString()).order('starts_at').then(({ data }) => setOff((data as TimeOff[]) ?? []));
  };
  useEffect(load, []);

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r!.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function saveHours() {
    if (!rows) return;
    if (rows.some((r) => r.end_time <= r.start_time)) return setMsg('La un interval, ora de final e înaintea celei de început.');
    // înlocuim tot programul (puține rânduri)
    const del = await supabase!.from('working_hours').delete().gte('weekday', 0);
    if (del.error) return setMsg('Eroare: ' + del.error.message);
    if (rows.length) {
      const ins = await supabase!.from('working_hours').insert(rows);
      if (ins.error) return setMsg('Eroare: ' + ins.error.message);
    }
    setMsg('Program salvat.');
  }

  async function addOff(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase!.from('time_off').insert({
      starts_at: localToIso(newOff.from, newOff.fromT),
      ends_at: localToIso(newOff.to || newOff.from, newOff.toT),
      note: newOff.note || null,
    });
    if (error) return setMsg('Verifică datele: sfârșitul trebuie să fie după început.');
    setNewOff({ from: '', fromT: '00:00', to: '', toT: '23:59', note: '' });
    setMsg('Zi liberă adăugată.');
    load();
  }

  async function delOff(id: string) {
    await supabase!.from('time_off').delete().eq('id', id);
    load();
  }

  return (
    <div>
      <div className="adm-head"><h1 className="display">Program</h1></div>
      <p className="muted">Pentru pauză, pune două intervale în aceeași zi (ex. 10:00–14:00 și 15:00–19:00).</p>

      {rows === null ? <p className="muted">Se încarcă…</p> : (
        <div className="hours-edit">
          {ORDER.map((wd) => {
            const idx = rows.map((r, i) => [r, i] as const).filter(([r]) => r.weekday === wd);
            return (
              <div key={wd} className="hours-day">
                <strong>{WEEKDAYS[wd]}</strong>
                <div className="hours-ranges">
                  {idx.length === 0 && <span className="muted">liber</span>}
                  {idx.map(([r, i]) => (
                    <div key={i} className="hours-range">
                      <input className="input" type="time" step={300} value={r.start_time} onChange={(e) => update(i, { start_time: e.target.value })} aria-label="De la" />
                      <span>–</span>
                      <input className="input" type="time" step={300} value={r.end_time} onChange={(e) => update(i, { end_time: e.target.value })} aria-label="Până la" />
                      <button className="icon-btn" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Șterge intervalul">×</button>
                    </div>
                  ))}
                  <button className="link-btn" onClick={() => setRows([...rows, { weekday: wd, start_time: '10:00', end_time: '18:00' }])}>+ interval</button>
                </div>
              </div>
            );
          })}
          <button className="btn-neon" onClick={saveHours}>Salvează programul</button>
        </div>
      )}

      <h2 className="display adm-h2">Zile libere / indisponibil</h2>
      <form className="off-form" onSubmit={addOff}>
        <div className="grid2">
          <label className="field"><span>De la</span><input className="input" type="date" required value={newOff.from} onChange={(e) => setNewOff({ ...newOff, from: e.target.value })} /></label>
          <label className="field"><span>Ora</span><input className="input" type="time" value={newOff.fromT} onChange={(e) => setNewOff({ ...newOff, fromT: e.target.value })} /></label>
          <label className="field"><span>Până la</span><input className="input" type="date" value={newOff.to} onChange={(e) => setNewOff({ ...newOff, to: e.target.value })} /></label>
          <label className="field"><span>Ora</span><input className="input" type="time" value={newOff.toT} onChange={(e) => setNewOff({ ...newOff, toT: e.target.value })} /></label>
        </div>
        <label className="field"><span>Notă (doar pentru tine)</span><input className="input" value={newOff.note} onChange={(e) => setNewOff({ ...newOff, note: e.target.value })} /></label>
        <button className="btn-ghost">Adaugă</button>
      </form>
      <ul className="off-list">
        {off.map((o) => (
          <li key={o.id}>
            <span>{fmtDate(o.starts_at)} {fmtTime(o.starts_at)} → {fmtDate(o.ends_at)} {fmtTime(o.ends_at)}{o.note ? ` · ${o.note}` : ''}</span>
            <button className="icon-btn" onClick={() => delOff(o.id)} aria-label="Șterge">×</button>
          </li>
        ))}
      </ul>
      {msg && <div className="toast" role="status" onClick={() => setMsg(null)}>{msg}</div>}
    </div>
  );
}
