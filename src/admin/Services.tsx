import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { clearSiteCache } from '../lib/useSite';
import type { Service } from '../lib/types';

type Draft = Omit<Service, 'id'> & { id?: string };
const EMPTY: Draft = { name: '', description: '', duration_min: 30, price: null, price_note: '', active: true, sort: 0 };

export default function Services() {
  const [list, setList] = useState<Service[] | null>(null);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => supabase!.from('services').select('*').order('sort').order('name').then(({ data }) => setList((data as Service[]) ?? []));
  useEffect(() => { load(); }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const row = { ...edit, description: edit.description || null, price_note: edit.price_note || null };
    const { error } = edit.id
      ? await supabase!.from('services').update(row).eq('id', edit.id)
      : await supabase!.from('services').insert(row);
    if (error) return setMsg('Nu s-a salvat: ' + error.message);
    clearSiteCache();
    setEdit(null);
    setMsg('Salvat.');
    load();
  }

  async function remove(s: Service) {
    if (!window.confirm(`Ștergi „${s.name}”? Programările vechi rămân.`)) return;
    await supabase!.from('services').delete().eq('id', s.id);
    clearSiteCache();
    load();
  }

  return (
    <div>
      <div className="adm-head">
        <h1 className="display">Servicii</h1>
        <button className="btn-neon btn-neon--sm" onClick={() => setEdit({ ...EMPTY, sort: (list?.length ?? 0) + 1 })}>+ Serviciu</button>
      </div>
      {list === null && <p className="muted">Se încarcă…</p>}
      {list?.length === 0 && <p className="muted adm-empty">Adaugă primul serviciu ca să poată începe programările.</p>}
      <ul className="svc-list">
        {list?.map((s) => (
          <li key={s.id} className={s.active ? '' : 'off'}>
            <div>
              <strong>{s.name}</strong>
              <span className="muted"> · {s.duration_min} min · {s.price != null ? `${s.price_note ? s.price_note + ' ' : ''}${s.price} lei` : 'fără preț'}{s.active ? '' : ' · ascuns'}</span>
            </div>
            <div className="svc-actions">
              <button className="link-btn" onClick={() => setEdit(s)}>Editează</button>
              <button className="link-btn danger" onClick={() => remove(s)}>Șterge</button>
            </div>
          </li>
        ))}
      </ul>

      {edit && (
        <div className="modal" role="dialog" aria-label="Serviciu" onClick={() => setEdit(null)}>
          <form className="modal__box" onSubmit={save} onClick={(e) => e.stopPropagation()}>
            <h2 className="display">{edit.id ? 'Editează' : 'Serviciu nou'}</h2>
            <label className="field"><span>Nume</span><input className="input" required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <label className="field"><span>Descriere (opțional)</span><textarea className="input" value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></label>
            <div className="grid2">
              <label className="field"><span>Durată (min)</span><input className="input" type="number" min={5} max={480} step={5} required value={edit.duration_min} onChange={(e) => setEdit({ ...edit, duration_min: Number(e.target.value) })} /></label>
              <label className="field"><span>Preț (lei)</span><input className="input" type="number" min={0} step={1} value={edit.price ?? ''} onChange={(e) => setEdit({ ...edit, price: e.target.value === '' ? null : Number(e.target.value) })} /></label>
            </div>
            <div className="grid2">
              <label className="field"><span>Înainte de preț (ex. „de la”)</span><input className="input" value={edit.price_note ?? ''} onChange={(e) => setEdit({ ...edit, price_note: e.target.value })} /></label>
              <label className="field"><span>Ordine</span><input className="input" type="number" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: Number(e.target.value) })} /></label>
            </div>
            <label className="adm-check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> vizibil pe site</label>
            <div className="modal__actions">
              <button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Renunță</button>
              <button className="btn-neon">Salvează</button>
            </div>
          </form>
        </div>
      )}
      {msg && <div className="toast" role="status" onClick={() => setMsg(null)}>{msg}</div>}
    </div>
  );
}
