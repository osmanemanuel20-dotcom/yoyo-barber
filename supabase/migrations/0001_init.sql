-- Yoyo – programări
-- Ora locală folosită peste tot: Europe/Bucharest


-- ---------- Tabele ----------

create table public.settings (
  id               int primary key default 1 check (id = 1),
  display_name     text not null default 'Yoyo',
  tagline          text,
  bio              text,
  phone            text,
  instagram        text default 'twerk4yoyo',
  offers_home      boolean not null default true,   -- clientul vine la Yoyo acasă
  offers_travel    boolean not null default true,   -- Yoyo merge la client
  area_public      text,          -- zona afișată public (ex. cartierul), fără adresa exactă
  travel_area      text,          -- zona acoperită la deplasări
  travel_fee       numeric(8,2) check (travel_fee >= 0),
  travel_buffer_min int not null default 30 check (travel_buffer_min between 0 and 240),
  address          text,          -- adresă publică, dacă va avea vreodată salon
  slot_step_min    int not null default 15  check (slot_step_min between 5 and 120),
  buffer_min       int not null default 0   check (buffer_min between 0 and 180),
  min_notice_min   int not null default 120 check (min_notice_min >= 0),
  max_days_ahead   int not null default 30  check (max_days_ahead between 1 and 180),
  cancel_notice_min int not null default 180 check (cancel_notice_min >= 0),
  auto_confirm     boolean not null default true,
  notify_email     text,          -- unde primește Yoyo mail la fiecare programare
  updated_at       timestamptz not null default now()
);
insert into public.settings (id, travel_fee) values (1, 100);  -- taxa de deplasare, modificabilă din admin

-- Adresa de acasă: vizibilă doar adminului și clientului cu programare confirmată
create table public.settings_private (
  id              int primary key default 1 check (id = 1),
  private_address text
);
insert into public.settings_private (id) values (1);

create table public.services (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  description  text,
  duration_min int  not null check (duration_min between 5 and 480),
  price        numeric(8,2) check (price >= 0),
  price_note   text,             -- ex. „de la”
  active       boolean not null default true,
  sort         int not null default 0,
  created_at   timestamptz not null default now()
);

-- Mai multe intervale pe zi = pauze (ex. 10–14 și 15–19)
create table public.working_hours (
  id         uuid primary key default gen_random_uuid(),
  weekday    int  not null check (weekday between 0 and 6),  -- 0 = duminică
  start_time time not null,
  end_time   time not null,
  check (end_time > start_time)
);

create table public.time_off (
  id        uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at   timestamptz not null,
  note      text,
  check (ends_at > starts_at)
);

create table public.bookings (
  id             uuid primary key default gen_random_uuid(),
  service_id     uuid references public.services(id) on delete set null,
  service_name   text not null,
  starts_at      timestamptz not null,
  ends_at        timestamptz not null,
  client_name    text not null check (char_length(client_name) between 2 and 80),
  client_phone   text not null check (char_length(client_phone) between 6 and 20),
  client_email   text check (client_email is null or client_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  visit_type     text not null default 'acasa' check (visit_type in ('acasa', 'deplasare')),
  client_address text,
  note           text check (note is null or char_length(note) <= 500),
  status         text not null default 'confirmed'
                 check (status in ('pending', 'confirmed', 'cancelled', 'completed', 'no_show')),
  source         text not null default 'online' check (source in ('online', 'manual')),
  cancel_token   uuid not null default gen_random_uuid(),
  notified_at    timestamptz,      -- mailurile au fost trimise
  created_at     timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index bookings_starts_idx on public.bookings (starts_at);
create unique index bookings_token_idx on public.bookings (cancel_token);

create table public.gallery (
  id         uuid primary key default gen_random_uuid(),
  path       text not null,        -- cale în bucket-ul „gallery”
  alt        text not null default 'Tunsoare realizată de Yoyo',
  featured   boolean not null default false,
  sort       int not null default 0,
  created_at timestamptz not null default now()
);

create table public.admins (
  user_id uuid primary key
);

-- ---------- Ajutătoare ----------

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Programările care blochează calendarul
create or replace function public._busy(p_from timestamptz, p_to timestamptz, p_buffer int, p_travel int)
returns table (b_start timestamptz, b_end timestamptz)
language sql stable security definer set search_path = public as $$
  select starts_at - make_interval(mins => x.pad), ends_at + make_interval(mins => x.pad)
    from public.bookings
    cross join lateral (select p_buffer + case when visit_type = 'deplasare' then p_travel else 0 end as pad) x
   where status in ('pending', 'confirmed')
     and starts_at < p_to + make_interval(mins => p_buffer + p_travel)
     and ends_at   > p_from - make_interval(mins => p_buffer + p_travel)
  union all
  select starts_at, ends_at from public.time_off
   where starts_at < p_to and ends_at > p_from;
$$;

-- ---------- Disponibilitate (public) ----------

create or replace function public.get_availability(p_service uuid, p_date date, p_visit text default 'acasa')
returns setof timestamptz
language plpgsql stable security definer set search_path = public as $$
declare
  s        public.settings;
  dur      int;
  wh       record;
  slot     timestamptz;
  slot_end timestamptz;
  win_end  timestamptz;
  earliest timestamptz;
  today    date := (now() at time zone 'Europe/Bucharest')::date;
  pad      int;
begin
  select * into s from public.settings where id = 1;
  select duration_min into dur from public.services where id = p_service and active;
  if dur is null then return; end if;
  if (p_visit = 'acasa' and not s.offers_home) or (p_visit = 'deplasare' and not s.offers_travel)
     or p_visit not in ('acasa', 'deplasare') then return; end if;
  -- la deplasare, timpul de drum trebuie să fie liber înainte și după
  pad := case when p_visit = 'deplasare' then s.travel_buffer_min else 0 end;
  if p_date < today or p_date > today + s.max_days_ahead then return; end if;

  earliest := now() + make_interval(mins => s.min_notice_min);

  for wh in
    select start_time, end_time from public.working_hours
     where weekday = extract(dow from p_date)::int
     order by start_time
  loop
    slot    := (p_date + wh.start_time) at time zone 'Europe/Bucharest';
    win_end := (p_date + wh.end_time)   at time zone 'Europe/Bucharest';
    while slot + make_interval(mins => dur) <= win_end loop
      slot_end := slot + make_interval(mins => dur);
      if slot >= earliest and not exists (
           select 1 from public._busy(slot - make_interval(mins => pad), slot_end + make_interval(mins => pad),
                                      s.buffer_min, s.travel_buffer_min) b
            where b.b_start < slot_end + make_interval(mins => pad)
              and b.b_end   > slot - make_interval(mins => pad)
         ) then
        return next slot;
      end if;
      slot := slot + make_interval(mins => s.slot_step_min);
    end loop;
  end loop;
end;
$$;

-- Zilele cu cel puțin un loc liber (pentru calendar)
create or replace function public.get_open_days(p_service uuid, p_from date, p_to date, p_visit text default 'acasa')
returns setof date
language plpgsql stable security definer set search_path = public as $$
declare d date;
begin
  if p_to - p_from > 62 then p_to := p_from + 62; end if;
  d := p_from;
  while d <= p_to loop
    if exists (select 1 from public.get_availability(p_service, d, p_visit)) then
      return next d;
    end if;
    d := d + 1;
  end loop;
end;
$$;

-- ---------- Rezervare (public) ----------

create or replace function public.create_booking(
  p_service uuid, p_starts_at timestamptz,
  p_name text, p_phone text, p_email text default null,
  p_address text default null, p_note text default null, p_visit text default 'acasa'
)
returns table (id uuid, cancel_token uuid, status text, starts_at timestamptz, ends_at timestamptz, service_name text)
language plpgsql volatile security definer set search_path = public as $$
declare
  s   public.settings;
  svc public.services;
  b   public.bookings;
  local_date date;
begin
  -- un singur frizer: serializăm rezervările ca să nu existe suprapuneri
  perform pg_advisory_xact_lock(727274);

  select * into s from public.settings where public.settings.id = 1;
  select * into svc from public.services where public.services.id = p_service and active;
  if svc.id is null then raise exception 'SERVICE_NOT_FOUND'; end if;

  if p_visit = 'deplasare' and coalesce(trim(p_address), '') = '' then
    raise exception 'ADDRESS_REQUIRED';
  end if;

  local_date := (p_starts_at at time zone 'Europe/Bucharest')::date;
  if not exists (select 1 from public.get_availability(p_service, local_date, p_visit) a where a = p_starts_at) then
    raise exception 'SLOT_TAKEN';
  end if;

  insert into public.bookings (service_id, service_name, starts_at, ends_at,
                               client_name, client_phone, client_email, visit_type, client_address, note,
                               status, source)
  values (svc.id, svc.name, p_starts_at, p_starts_at + make_interval(mins => svc.duration_min),
          trim(p_name), trim(p_phone), nullif(trim(p_email), ''), p_visit,
          case when p_visit = 'deplasare' then nullif(trim(p_address), '') end,
          nullif(trim(p_note), ''),
          case when s.auto_confirm then 'confirmed' else 'pending' end, 'online')
  returning * into b;

  return query select b.id, b.cancel_token, b.status, b.starts_at, b.ends_at, b.service_name;
end;
$$;

-- Clientul își vede programarea din link (fără alte date)
create or replace function public.get_booking_by_token(p_token uuid)
returns table (service_name text, starts_at timestamptz, ends_at timestamptz, status text,
               client_name text, can_cancel boolean, address text, visit_type text)
language sql stable security definer set search_path = public as $$
  select b.service_name, b.starts_at, b.ends_at, b.status, b.client_name,
         b.status in ('pending', 'confirmed')
           and b.starts_at > now() + make_interval(mins => s.cancel_notice_min),
         case when b.status = 'confirmed' and b.visit_type = 'acasa'
              then coalesce(p.private_address, s.address) end,
         b.visit_type
    from public.bookings b cross join public.settings s cross join public.settings_private p
   where b.cancel_token = p_token and s.id = 1 and p.id = 1;
$$;

create or replace function public.cancel_booking_by_token(p_token uuid)
returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  update public.bookings b set status = 'cancelled'
    from public.settings s
   where s.id = 1 and b.cancel_token = p_token
     and b.status in ('pending', 'confirmed')
     and b.starts_at > now() + make_interval(mins => s.cancel_notice_min);
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ---------- Admin: adăugare rapidă / mutare (verifică doar suprapunerea) ----------

create or replace function public.admin_save_booking(
  p_id uuid, p_service uuid, p_starts_at timestamptz, p_duration_min int,
  p_name text, p_phone text, p_note text default null, p_status text default 'confirmed',
  p_visit text default 'acasa', p_address text default null
)
returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  svc_name text;
  v_end timestamptz := p_starts_at + make_interval(mins => p_duration_min);
  v_id uuid;
begin
  if not public.is_admin() then raise exception 'NOT_ADMIN'; end if;
  perform pg_advisory_xact_lock(727274);

  select name into svc_name from public.services where id = p_service;

  if p_status in ('pending', 'confirmed') and exists (
       select 1 from public.bookings b
        where b.status in ('pending', 'confirmed')
          and (p_id is null or b.id <> p_id)
          and b.starts_at < v_end and b.ends_at > p_starts_at) then
    raise exception 'OVERLAP';
  end if;

  if p_id is null then
    insert into public.bookings (service_id, service_name, starts_at, ends_at,
                                 client_name, client_phone, note, status, source, visit_type, client_address)
    values (p_service, coalesce(svc_name, 'Programare'), p_starts_at, v_end,
            p_name, p_phone, p_note, p_status, 'manual', p_visit, p_address)
    returning id into v_id;
  else
    update public.bookings
       set service_id = p_service, service_name = coalesce(svc_name, service_name),
           starts_at = p_starts_at, ends_at = v_end,
           client_name = p_name, client_phone = p_phone, note = p_note, status = p_status,
           visit_type = p_visit, client_address = p_address
     where id = p_id
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- ---------- Securitate (RLS) ----------

alter table public.settings      enable row level security;
alter table public.services      enable row level security;
alter table public.working_hours enable row level security;
alter table public.time_off      enable row level security;
alter table public.bookings      enable row level security;
alter table public.gallery       enable row level security;
alter table public.admins        enable row level security;
alter table public.settings_private enable row level security;

create policy "public read settings" on public.settings      for select using (true);
create policy "public read services" on public.services      for select using (active or public.is_admin());
create policy "public read hours"    on public.working_hours for select using (true);
create policy "public read gallery"  on public.gallery       for select using (true);

create policy "admin settings" on public.settings      for update using (public.is_admin()) with check (public.is_admin());
create policy "admin services" on public.services      for all    using (public.is_admin()) with check (public.is_admin());
create policy "admin hours"    on public.working_hours for all    using (public.is_admin()) with check (public.is_admin());
create policy "admin time_off" on public.time_off      for all    using (public.is_admin()) with check (public.is_admin());
create policy "admin bookings" on public.bookings      for all    using (public.is_admin()) with check (public.is_admin());
create policy "admin gallery"  on public.gallery       for all    using (public.is_admin()) with check (public.is_admin());
create policy "admin self"     on public.admins        for select using (user_id = auth.uid());
create policy "admin private"  on public.settings_private for all using (public.is_admin()) with check (public.is_admin());

-- Funcțiile publice
revoke all on function public._busy(timestamptz, timestamptz, int, int) from public, anon, authenticated;
revoke all on function public.admin_save_booking(uuid, uuid, timestamptz, int, text, text, text, text, text, text) from public, anon;
grant execute on function public.get_availability(uuid, date, text) to anon, authenticated;
grant execute on function public.get_open_days(uuid, date, date, text) to anon, authenticated;
grant execute on function public.create_booking(uuid, timestamptz, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_booking_by_token(uuid) to anon, authenticated;
grant execute on function public.cancel_booking_by_token(uuid) to anon, authenticated;
grant execute on function public.admin_save_booking(uuid, uuid, timestamptz, int, text, text, text, text, text, text) to authenticated;

-- Notificări live în admin
alter publication supabase_realtime add table public.bookings;

-- ---------- Poze (Storage) ----------

insert into storage.buckets (id, name, public) values ('gallery', 'gallery', true)
on conflict (id) do nothing;

create policy "gallery public read" on storage.objects for select using (bucket_id = 'gallery');
create policy "gallery admin insert" on storage.objects for insert with check (bucket_id = 'gallery' and public.is_admin());
create policy "gallery admin update" on storage.objects for update using (bucket_id = 'gallery' and public.is_admin());
create policy "gallery admin delete" on storage.objects for delete using (bucket_id = 'gallery' and public.is_admin());
