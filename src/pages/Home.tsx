import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Intro, { introAlreadySeen } from '../components/Intro';
import { useSite } from '../lib/useSite';
import { photoUrl } from '../lib/supabase';
import { WEEKDAYS, fmtDuration, fmtPrice } from '../lib/time';
import type { GalleryItem, WorkingHour } from '../lib/types';
import './home.css';

const TILTS = [-4, 3, -2, 5, -3, 2, -5, 4];

function Print({ item, i, big = false, onOpen }: { item?: GalleryItem; i: number; big?: boolean; onOpen?: () => void }) {
  const tilt = TILTS[i % TILTS.length] * (big ? 0.4 : 1);
  return (
    <figure className={`print ${big ? 'print--big' : ''} ${item ? '' : 'print--empty'}`} style={{ rotate: `${tilt}deg` }}>
      <span className="tape" style={{ rotate: `${-tilt * 2}deg` }} aria-hidden="true" />
      {item ? (
        <button className="print__btn" onClick={onOpen} aria-label={`Mărește: ${item.alt}`}>
          <img src={photoUrl(item.path)} alt={item.alt} loading={big ? 'eager' : 'lazy'} decoding="async" />
        </button>
      ) : (
        <div className="print__ph" aria-hidden="true"><span className="script">yoyo</span></div>
      )}
    </figure>
  );
}

function groupHours(hours: WorkingHour[]) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order.map((wd) => ({
    wd,
    ranges: hours.filter((h) => h.weekday === wd).map((h) => `${h.start_time.slice(0, 5)}–${h.end_time.slice(0, 5)}`),
  }));
}

export default function Home() {
  const site = useSite();
  const [introOpen, setIntroOpen] = useState(() => !introAlreadySeen());
  const [arrived, setArrived] = useState(false);
  const [lightbox, setLightbox] = useState<GalleryItem | null>(null);

  useEffect(() => {
    if (!introOpen) requestAnimationFrame(() => setArrived(true));
  }, [introOpen]);

  useEffect(() => {
    if (!lightbox) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setLightbox(null);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [lightbox]);

  const s = site.settings;
  const g = site.gallery;
  const featured = g.find((x) => x.featured) ?? g[0];
  const around = g.filter((x) => x !== featured).slice(0, 4);
  const wallItems: (GalleryItem | undefined)[] = g.length ? g : Array.from({ length: 6 }, () => undefined);
  const hours = groupHours(site.hours);
  const name = s?.display_name || 'Yoyo';

  return (
    <div className={`home ${arrived ? 'home--arrived' : ''}`}>
      {introOpen && <Intro onDone={() => setIntroOpen(false)} onPan={() => setArrived(true)} />}

      <header className="topbar">
        <Link to="/" className="logo script" aria-label={`${name} – acasă`}>yoyo</Link>
        <nav className="topnav" aria-label="Meniu">
          <a href="#lucrari">Lucrări</a>
          <a href="#servicii">Servicii</a>
          <a href="#unde">Unde</a>
        </nav>
        <Link to="/programare" className="btn-neon btn-neon--sm">Programează-te</Link>
      </header>

      {/* ---------- peretele cu printuri ---------- */}
      <section className="wall-hero" aria-label="Lucrări recente">
        <div className="wall-hero__bg" aria-hidden="true" />

        <div className="pinboard">
          <div className="pinboard__side pinboard__side--l">
            {[0, 1].map((i) => <Print key={i} i={i + 1} item={g.length ? around[i] : undefined} onOpen={() => around[i] && setLightbox(around[i])} />)}
          </div>
          <Print big i={0} item={featured} onOpen={() => featured && setLightbox(featured)} />
          <div className="pinboard__side pinboard__side--r">
            {[2, 3].map((i) => <Print key={i} i={i + 1} item={g.length ? around[i] : undefined} onOpen={() => around[i] && setLightbox(around[i])} />)}
          </div>
        </div>

        <div className="hero-copy">
          <h1 className="hero-title">
            <span className="script hero-title__name">{name}</span>
            <span className="display hero-title__role">barber</span>
          </h1>
          {s?.tagline && <p className="hero-tag">{s.tagline}</p>}
        </div>

        <nav className="stickers" aria-label="Secțiuni">
          <a href="#lucrari" className="sticker" style={{ rotate: '-3deg' }}>Lucrări</a>
          {s?.bio && <a href="#despre" className="sticker" style={{ rotate: '2deg' }}>Despre</a>}
          <a href="#servicii" className="sticker" style={{ rotate: '-1deg' }}>Servicii</a>
          <a href="#unde" className="sticker" style={{ rotate: '3deg' }}>Unde</a>
          <Link to="/programare" className="sticker sticker--hot" style={{ rotate: '-2deg' }}>Programare</Link>
        </nav>
      </section>

      {!site.connected && (
        <div className="wrap"><p className="notice">Programările online se activează în curând.</p></div>
      )}

      {/* ---------- lucrări ---------- */}
      <section id="lucrari" className="section wrap">
        <h2 className="sec-title"><span className="display">Lucrări</span><span className="script">recente</span></h2>
        <div className="wall-grid">
          {wallItems.map((item, i) => (
            <Print key={item?.id ?? i} i={i} item={item} onOpen={() => item && setLightbox(item)} />
          ))}
        </div>
        {s?.instagram && (
          <p className="more">
            Mai multe pe{' '}
            <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noreferrer">@{s.instagram}</a>
          </p>
        )}
      </section>

      {/* ---------- despre ---------- */}
      {s?.bio && (
        <section id="despre" className="section wrap about">
          <h2 className="sec-title"><span className="display">Despre</span><span className="script">{name}</span></h2>
          <p className="about__text">{s.bio}</p>
        </section>
      )}

      {/* ---------- servicii ---------- */}
      <section id="servicii" className="section wrap">
        <h2 className="sec-title"><span className="display">Servicii</span><span className="script">&amp; prețuri</span></h2>
        {site.services.length ? (
          <ul className="services">
            {site.services.map((sv) => (
              <li key={sv.id} className="service">
                <div className="service__main">
                  <h3>{sv.name}</h3>
                  {sv.description && <p>{sv.description}</p>}
                  <span className="service__dur">{fmtDuration(sv.duration_min)}</span>
                </div>
                <div className="service__side">
                  <strong className="service__price">{fmtPrice(sv.price, sv.price_note)}</strong>
                  <Link to={`/programare?s=${sv.id}`} className="service__go" aria-label={`Programează-te pentru ${sv.name}`}>Alege →</Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{site.ready ? 'Lista de servicii apare aici în curând.' : 'Se încarcă…'}</p>
        )}
      </section>

      {/* ---------- unde ---------- */}
      <section id="unde" className="section wrap">
        <h2 className="sec-title"><span className="display">Unde</span><span className="script">tundem</span></h2>
        <div className="where">
          {(s?.offers_home ?? true) && (
            <article className="where__card">
              <span className="where__tag">La mine</span>
              <h3>Vii tu la {name}</h3>
              <p>{s?.area_public ? `Zona: ${s.area_public}.` : ''} Adresa exactă o primești după ce programarea e confirmată.</p>
            </article>
          )}
          {(s?.offers_travel ?? true) && (
            <article className="where__card where__card--hot">
              <span className="where__tag">Deplasare</span>
              <h3>Vine {name} la tine</h3>
              <p>
                {s?.travel_area ? `Zona acoperită: ${s.travel_area}. ` : ''}
                {s?.travel_fee != null ? `Taxă de deplasare: ${fmtPrice(s.travel_fee)}.` : ''}
              </p>
            </article>
          )}
        </div>

        {site.hours.length > 0 && (
          <div className="hours">
            <h3 className="display">Program</h3>
            <dl>
              {hours.map((h) => (
                <div key={h.wd} className={h.ranges.length ? '' : 'closed'}>
                  <dt>{WEEKDAYS[h.wd]}</dt>
                  <dd>{h.ranges.length ? h.ranges.join(', ') : 'închis'}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>

      <section className="section wrap cta">
        <p className="script cta__script">te aștept în scaun</p>
        <Link to="/programare" className="btn-neon">Programează-te</Link>
      </section>

      <footer className="footer wrap">
        <span className="script footer__logo">yoyo</span>
        <div className="footer__links">
          {s?.phone && <a href={`tel:${s.phone.replace(/\s/g, '')}`}>{s.phone}</a>}
          {s?.instagram && <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noreferrer">Instagram</a>}
        </div>
        <small>© {new Date().getFullYear()} {name}</small>
      </footer>

      <div className="mobile-cta">
        <Link to="/programare" className="btn-neon">Programează-te</Link>
      </div>

      {lightbox && (
        <div className="lightbox" role="dialog" aria-label={lightbox.alt} onClick={() => setLightbox(null)}>
          <img src={photoUrl(lightbox.path)} alt={lightbox.alt} />
          <button className="btn-ghost lightbox__close" onClick={() => setLightbox(null)}>Închide</button>
        </div>
      )}
    </div>
  );
}
