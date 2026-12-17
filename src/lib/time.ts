export const TZ = 'Europe/Bucharest';

export const WEEKDAYS = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'];
export const WEEKDAYS_SHORT = ['Dum', 'Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm'];

/** YYYY-MM-DD în ora României */
export function dateKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n, 12));
  return dt.toISOString().slice(0, 10);
}

export function weekdayOf(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

export function fmtTime(iso: string): string {
  return new Intl.DateTimeFormat('ro-RO', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function fmtDate(iso: string): string {
  return new Intl.DateTimeFormat('ro-RO', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso));
}

export function fmtDayKey(key: string): { wd: string; day: string; month: string } {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return {
    wd: WEEKDAYS_SHORT[dt.getUTCDay()],
    day: String(d),
    month: new Intl.DateTimeFormat('ro-RO', { month: 'short', timeZone: 'UTC' }).format(dt).replace('.', ''),
  };
}

/** ora locală (Europe/Bucharest) → ISO UTC; folosit în admin la adăugare manuală */
export function localToIso(key: string, hhmm: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offset = (t: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date(t));
    const g = (k: string) => Number(parts.find((p) => p.type === k)!.value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute')) - t;
  };
  let t = guess - offset(guess);
  t = guess - offset(t);
  return new Date(t).toISOString();
}

export function fmtPrice(p: number | null, note?: string | null): string {
  if (p == null) return note || 'preț la cerere';
  return `${note ? note + ' ' : ''}${Number(p).toLocaleString('ro-RO')} lei`;
}

export function fmtDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** fișier .ics pentru „Adaugă în calendar” */
export function icsFile(title: string, startIso: string, endIso: string, location?: string | null): string {
  const f = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//yoyo//programari//RO', 'BEGIN:VEVENT',
    `UID:${f(startIso)}-${Math.random().toString(36).slice(2)}@yoyo`,
    `DTSTAMP:${f(new Date().toISOString())}`, `DTSTART:${f(startIso)}`, `DTEND:${f(endIso)}`,
    `SUMMARY:${title}`, ...(location ? [`LOCATION:${location.replace(/,/g, '\\,')}`] : []),
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(lines.join('\r\n'));
}
