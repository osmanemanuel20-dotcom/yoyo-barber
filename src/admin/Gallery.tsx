import { useEffect, useState } from 'react';
import { GALLERY_BUCKET, photoUrl, supabase } from '../lib/supabase';
import { clearSiteCache } from '../lib/useSite';
import type { GalleryItem } from '../lib/types';

/** micșorează poza înainte de upload (max 1600px, WebP) */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('conversie'))), 'image/webp', 0.84));
}

export default function Gallery() {
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => supabase!.from('gallery').select('*').order('sort').order('created_at', { ascending: false }).then(({ data }) => setItems((data as GalleryItem[]) ?? []));
  useEffect(() => { load(); }, []);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    let n = 0;
    for (const f of Array.from(files)) {
      n++;
      setBusy(`Se încarcă ${n}/${files.length}…`);
      try {
        const blob = await shrink(f);
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
        const up = await supabase!.storage.from(GALLERY_BUCKET).upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' });
        if (up.error) throw up.error;
        const ins = await supabase!.from('gallery').insert({ path, sort: 0 });
        if (ins.error) throw ins.error;
      } catch (e) {
        setMsg(`Nu s-a încărcat ${f.name}: ${(e as Error).message}`);
      }
    }
    setBusy(null);
    clearSiteCache();
    load();
  }

  async function patch(it: GalleryItem, p: Partial<GalleryItem>) {
    if (p.featured) await supabase!.from('gallery').update({ featured: false }).neq('id', it.id);
    await supabase!.from('gallery').update(p).eq('id', it.id);
    clearSiteCache();
    load();
  }

  async function remove(it: GalleryItem) {
    if (!window.confirm('Ștergi poza?')) return;
    await supabase!.storage.from(GALLERY_BUCKET).remove([it.path]);
    await supabase!.from('gallery').delete().eq('id', it.id);
    clearSiteCache();
    load();
  }

  return (
    <div>
      <div className="adm-head">
        <h1 className="display">Galerie</h1>
        <label className="btn-neon btn-neon--sm upload-btn">
          + Poze
          <input type="file" accept="image/*" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </label>
      </div>
      <p className="muted">Steaua = poza mare din centrul peretelui. Ordinea mică apare prima.</p>
      {busy && <p className="notice">{busy}</p>}
      {items?.length === 0 && <p className="muted adm-empty">Încă nu sunt poze. Pune originalele din telefon – arată mult mai bine decât cele de pe Instagram.</p>}
      <div className="gal-grid">
        {items?.map((it) => (
          <figure key={it.id} className={`gal-item ${it.featured ? 'is-featured' : ''}`}>
            <img src={photoUrl(it.path)} alt={it.alt} loading="lazy" />
            <figcaption>
              <input className="input" aria-label="Descriere poză" defaultValue={it.alt} onBlur={(e) => e.target.value !== it.alt && patch(it, { alt: e.target.value })} />
              <div className="gal-row">
                <button className={`icon-btn ${it.featured ? 'on' : ''}`} onClick={() => patch(it, { featured: !it.featured })} aria-label="Poza principală">★</button>
                <input className="input gal-sort" type="number" aria-label="Ordine" defaultValue={it.sort} onBlur={(e) => Number(e.target.value) !== it.sort && patch(it, { sort: Number(e.target.value) })} />
                <button className="icon-btn danger" onClick={() => remove(it)} aria-label="Șterge">×</button>
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
      {msg && <div className="toast" role="status" onClick={() => setMsg(null)}>{msg}</div>}
    </div>
  );
}
