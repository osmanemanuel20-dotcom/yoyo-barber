# Yoyo — site + programări

Vite + React + TypeScript, bază de date Supabase, hosting Vercel.

## Pornire locală

```bash
npm install
cp .env.example .env    # completează URL-ul și cheia publică (anon) din Supabase
npm run dev
```

## Configurare Supabase (o singură dată)

1. Creează un proiect Supabase (regiune Frankfurt).
2. În SQL Editor rulează `supabase/migrations/0001_init.sql`.
3. Authentication → Users → creează contul lui Yoyo (email + parolă).
4. Dă-i drept de admin (SQL Editor):
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'EMAILUL_LUI';
   ```
5. Authentication → Sign In / Providers → dezactivează „Allow new users to sign up”.
6. Pune în `.env` (și în Vercel → Environment Variables):
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## Mailuri de confirmare (opțional, Resend)

```bash
supabase functions deploy booking-notify --no-verify-jwt
supabase secrets set RESEND_API_KEY=... FROM_EMAIL="Yoyo <programari@domeniu.ro>" SITE_URL=https://domeniu.ro
```
În admin → Setări completează „Email unde primești programările”.
Fără acești pași programările merg normal, doar nu pleacă mailuri.

## Admin

`/admin` — login cu contul lui Yoyo. De acolo:
- Programări: azi / mâine / 7 zile, confirmă, gata, nu a venit, mută, anulează, adaugă rapid (din DM sau telefon), notificare live la programare nouă.
- Program: intervale pe zile (pauză = două intervale), zile libere.
- Servicii: nume, durată, preț.
- Galerie: urcă poze (se micșorează automat), poza principală, ordine.
- Setări: texte, telefon, Instagram, „la mine” / „deplasare”, taxa de deplasare, timpul de drum, reguli programări.

## Reguli programări

- Locurile libere se calculează în baza de date (`get_availability`), nu în browser.
- Două persoane nu pot lua aceeași oră (blocare la nivel de bază de date).
- Deplasare: cere adresa, adaugă taxa, blochează timp de drum înainte și după.
- Adresa de acasă apare doar clientului cu programare confirmată, în linkul lui.
- Clientul își vede / anulează programarea din `/p/<cod>`.

## Teste bază de date

```bash
node scripts/test-db.mjs
```

## Intro

`public/intro/` — clipul (scaunul + camera), prima și ultima imagine.
Scena 3D e în `scene/scene.py` (Blender).
