import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { clearSiteCache } from '../lib/useSite';
import type { Settings } from '../lib/types';

export default function SettingsForm() {
  const [s, setS] = useState<Settings | null>(null);
  const [home, setHome] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase!.from('settings').select('*').eq('id', 1).single().then(({ data }) => setS(data as Settings));
    supabase!.from('settings_private').select('private_address').eq('id', 1).single().then(({ data }) => setHome(data?.private_address ?? ''));
  }, []);

  if (!s) return <p className="muted">Se încarcă…</p>;
  const set = (p: Partial<Settings>) => setS({ ...s, ...p });
  const txt = (k: keyof Settings) => ({
    value: (s[k] as string | null) ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [k]: e.target.value || null } as Partial<Settings>),
  });
  const num = (k: keyof Settings) => ({
    value: (s[k] as number | null) ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: e.target.value === '' ? null : Number(e.target.value) } as Partial<Settings>),
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const a = await supabase!.from('settings').update({ ...s, updated_at: new Date().toISOString() }).eq('id', 1);
    const b = await supabase!.from('settings_private').update({ private_address: home || null }).eq('id', 1);
    const err = a.error || b.error;
    clearSiteCache();
    setMsg(err ? 'Nu s-a salvat: ' + err.message : 'Setări salvate.');
  }

  return (
    <form className="settings" onSubmit={save}>
      <div className="adm-head"><h1 className="display">Setări</h1></div>

      <fieldset>
        <legend>Pe site</legend>
        <label className="field"><span>Nume afișat</span><input className="input" required {...txt('display_name')} /></label>
        <label className="field"><span>Slogan scurt (sub nume)</span><input className="input" {...txt('tagline')} /></label>
        <label className="field"><span>Despre tine</span><textarea className="input" rows={5} {...txt('bio')} /></label>
        <div className="grid2">
          <label className="field"><span>Telefon</span><input className="input" type="tel" {...txt('phone')} /></label>
          <label className="field"><span>Instagram (fără @)</span><input className="input" {...txt('instagram')} /></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Unde tunzi</legend>
        <label className="adm-check"><input type="checkbox" checked={s.offers_home} onChange={(e) => set({ offers_home: e.target.checked })} /> Clienții vin la mine</label>
        <label className="field"><span>Zona afișată public (ex. cartierul)</span><input className="input" {...txt('area_public')} /></label>
        <label className="field"><span>Adresa exactă – o văd doar clienții confirmați</span><input className="input" value={home} onChange={(e) => setHome(e.target.value)} /></label>
        <label className="adm-check"><input type="checkbox" checked={s.offers_travel} onChange={(e) => set({ offers_travel: e.target.checked })} /> Fac deplasări</label>
        <div className="grid2">
          <label className="field"><span>Taxă deplasare (lei)</span><input className="input" type="number" min={0} {...num('travel_fee')} /></label>
          <label className="field"><span>Timp de drum blocat (min, înainte și după)</span><input className="input" type="number" min={0} max={240} step={5} required {...num('travel_buffer_min')} /></label>
        </div>
        <label className="field"><span>Zona în care faci deplasări</span><input className="input" {...txt('travel_area')} /></label>
      </fieldset>

      <fieldset>
        <legend>Reguli programări</legend>
        <label className="adm-check"><input type="checkbox" checked={s.auto_confirm} onChange={(e) => set({ auto_confirm: e.target.checked })} /> Confirmare automată (fără să aprob eu fiecare programare)</label>
        <div className="grid2">
          <label className="field"><span>Ore din X în X minute</span><input className="input" type="number" min={5} max={120} step={5} required {...num('slot_step_min')} /></label>
          <label className="field"><span>Pauză între clienți (min)</span><input className="input" type="number" min={0} max={180} step={5} required {...num('buffer_min')} /></label>
          <label className="field"><span>Cel mai devreme cu (min înainte)</span><input className="input" type="number" min={0} step={15} required {...num('min_notice_min')} /></label>
          <label className="field"><span>Cu câte zile înainte se pot programa</span><input className="input" type="number" min={1} max={180} required {...num('max_days_ahead')} /></label>
          <label className="field"><span>Anulare online până cu (min înainte)</span><input className="input" type="number" min={0} step={15} required {...num('cancel_notice_min')} /></label>
          <label className="field"><span>Email unde primești programările</span><input className="input" type="email" {...txt('notify_email')} /></label>
        </div>
      </fieldset>

      <button className="btn-neon">Salvează</button>
      {msg && <div className="toast" role="status" onClick={() => setMsg(null)}>{msg}</div>}
    </form>
  );
}
