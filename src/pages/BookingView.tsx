import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fmtDate, fmtTime } from '../lib/time';
import './booking.css';

interface View {
  service_name: string;
  starts_at: string;
  ends_at: string;
  status: string;
  client_name: string;
  can_cancel: boolean;
  address: string | null;
  visit_type: 'acasa' | 'deplasare';
}

const STATUS: Record<string, string> = {
  pending: 'În așteptare',
  confirmed: 'Confirmată',
  cancelled: 'Anulată',
  completed: 'Finalizată',
  no_show: 'Neprezentat',
};

export default function BookingView() {
  const { token } = useParams();
  const [v, setV] = useState<View | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => {
    if (!supabase || !token || !/^[0-9a-f-]{36}$/i.test(token)) return setV(null);
    supabase.rpc('get_booking_by_token', { p_token: token }).then(({ data }) => setV((data as View[])?.[0] ?? null));
  };
  useEffect(load, [token]);

  async function cancel() {
    if (!supabase || !token) return;
    if (!window.confirm('Sigur anulezi programarea?')) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('cancel_booking_by_token', { p_token: token });
    setBusy(false);
    setMsg(error || !data ? 'Nu s-a putut anula. E posibil să fie prea aproape de oră – sună-l pe Yoyo.' : 'Programarea a fost anulată.');
    load();
  }

  return (
    <div className="bk">
      <header className="bk-top">
        <Link to="/" className="bk-back">← Site</Link>
        <span className="display bk-title">Programarea ta</span>
        <Link to="/" className="bk-logo script" aria-label="Acasă">yoyo</Link>
      </header>
      <main className="bk-main">
        {v === undefined && <p className="muted">Se încarcă…</p>}
        {v === null && <p className="notice">Nu am găsit programarea. Verifică linkul.</p>}
        {v && (
          <div className="done">
            <p className="script done__script">salut, {v.client_name.split(' ')[0]}</p>
            <div className="ticket">
              <div><span>Serviciu</span><strong>{v.service_name}</strong></div>
              <div><span>Când</span><strong>{fmtDate(v.starts_at)}, {fmtTime(v.starts_at)}</strong></div>
              <div><span>Status</span><strong>{STATUS[v.status] ?? v.status}</strong></div>
              {v.visit_type === 'deplasare' && <div><span>Unde</span><strong>Vine la tine</strong></div>}
              {v.address && <div><span>Adresa</span><strong>{v.address}</strong></div>}
            </div>
            {v.visit_type === 'acasa' && !v.address && v.status === 'pending' && (
              <p className="muted">Adresa apare aici după confirmare.</p>
            )}
            {msg && <p className="notice" role="status">{msg}</p>}
            {v.can_cancel && (
              <button className="btn-ghost" style={{ justifySelf: 'center' }} onClick={cancel} disabled={busy}>
                {busy ? 'Se anulează…' : 'Anulează programarea'}
              </button>
            )}
            <Link to="/programare" className="btn-neon" style={{ justifySelf: 'center' }}>Programare nouă</Link>
          </div>
        )}
      </main>
    </div>
  );
}
