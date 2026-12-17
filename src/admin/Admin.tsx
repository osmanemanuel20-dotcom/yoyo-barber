import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Bookings from './Bookings';
import Hours from './Hours';
import Services from './Services';
import Gallery from './Gallery';
import SettingsForm from './SettingsForm';
import './admin.css';

export default function Admin() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session) return setIsAdmin(null);
    supabase.rpc('is_admin').then(({ data }) => setIsAdmin(!!data));
  }, [session]);

  if (!supabase) {
    return <div className="center-page"><p className="notice">Baza de date nu e conectată încă. Vezi README – pasul „Configurare”.</p></div>;
  }
  if (session === undefined) return <div className="center-page">Se încarcă…</div>;
  if (!session) return <Login />;
  if (isAdmin === null) return <div className="center-page">Se verifică accesul…</div>;
  if (!isAdmin) {
    return (
      <div className="center-page">
        <div>
          <p className="notice">Contul ăsta nu are acces de administrator.</p>
          <button className="btn-ghost" onClick={() => supabase!.auth.signOut()}>Ieși din cont</button>
        </div>
      </div>
    );
  }

  return (
    <div className="adm">
      <header className="adm-top">
        <Link to="/" className="script adm-logo">yoyo</Link>
        <span className="adm-badge">admin</span>
        <button className="btn-ghost adm-out" onClick={() => supabase!.auth.signOut()}>Ieși</button>
      </header>
      <main className="adm-main">
        <Routes>
          <Route index element={<Bookings />} />
          <Route path="program" element={<Hours />} />
          <Route path="servicii" element={<Services />} />
          <Route path="galerie" element={<Gallery />} />
          <Route path="setari" element={<SettingsForm />} />
        </Routes>
      </main>
      <nav className="adm-nav" aria-label="Admin">
        <NavLink end to="/admin">Programări</NavLink>
        <NavLink to="/admin/program">Program</NavLink>
        <NavLink to="/admin/servicii">Servicii</NavLink>
        <NavLink to="/admin/galerie">Galerie</NavLink>
        <NavLink to="/admin/setari">Setări</NavLink>
      </nav>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setErr('Email sau parolă greșită.');
  }

  return (
    <div className="center-page">
      <form className="adm-login" onSubmit={submit}>
        <p className="script adm-login__logo">yoyo</p>
        <label className="field"><span>Email</span>
          <input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field"><span>Parolă</span>
          <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn-neon" disabled={busy}>{busy ? 'Se intră…' : 'Intră'}</button>
      </form>
    </div>
  );
}
