import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import './intro.css';

const SEEN_KEY = 'yoyo_intro_seen';
const VIDEO = '/intro/intro-mobile.mp4';
const POSTER = '/intro/intro-mobile.jpg';

export function introAlreadySeen(): boolean {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* modul privat – ignorăm */
  }
}

type Phase = 'idle' | 'play' | 'out';

export default function Intro({ onDone, onPan }: { onDone: () => void; onPan?: () => void }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const video = useRef<HTMLVideoElement>(null);
  const panned = useRef(false);
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    markSeen();
    if (!panned.current) onPan?.();
    setPhase('out');
    window.setTimeout(onDone, 650);
  };

  // închidere cu Escape
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && finish();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = () => {
    const v = video.current;
    if (phase !== 'idle' || !v) return;
    setPhase('play');
    v.play().catch(finish);
  };

  const onTime = () => {
    const v = video.current;
    if (!v || panned.current) return;
    // spre final, pregătim peretele cu printuri sub intro
    if (v.duration && v.currentTime > v.duration - 0.45) {
      panned.current = true;
      onPan?.();
    }
  };

  return (
    <div className={`intro intro--${phase}`} role="dialog" aria-label="Intrare în camera lui Yoyo">
      <div className="intro__backdrop" style={{ backgroundImage: `url(${POSTER})` }} aria-hidden="true" />
      <video
        ref={video}
        className="intro__video"
        src={VIDEO}
        poster={POSTER}
        muted
        playsInline
        preload="auto"
        onTimeUpdate={onTime}
        onEnded={finish}
        aria-hidden="true"
      />
      <button className="intro__hit" onClick={start} aria-label="Apasă pe scaun ca să intri" />
      <p className="intro__hint">atinge scaunul</p>

      <div className="intro__ui">
        <button className="btn-ghost" onClick={finish}>Sari peste</button>
      </div>
      <Link to="/programare" className="btn-neon intro__book" onClick={markSeen}>
        Programează-te
      </Link>
    </div>
  );
}
