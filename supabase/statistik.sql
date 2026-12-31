-- ── Anonyme Besucherzählung ──────────────────────────────────────
-- Gespeichert werden nur Summen pro Stunde (z. B. "31.12. 16 Uhr, vokabeln, Aufruf, Handy: 12").
-- Keine IP-Adressen, keine Cookies, keine Kennungen, nichts über einzelne Personen.
create table public.visits (
  hour   timestamptz not null,
  event  text not null,   -- visit = Besuch, view = Seitenaufruf, quiz_start, quiz_done
  page   text not null,
  source text not null,   -- woher ein Besuch kommt (nur bei visit)
  device text not null,
  n      integer not null default 0,
  primary key (hour, event, page, source, device)
);
alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;
grant select on public.visits to authenticated;
create policy "Admins lesen die Statistik" on public.visits for select to authenticated
  using ((select public.is_admin()));

-- Zählen darf jeder, aber nur mit festen Werten: so kann niemand eigene Texte hineinschreiben
create function public.track(p_event text, p_page text, p_source text, p_device text) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if p_event is null or p_event not in ('visit','view','quiz_start','quiz_done')
     or p_page is null or p_page not in ('start','vokabeln','pronomina','deklinationen','konjugationen','steigerung',
       'unregelmaessige','kulturkunde','rangliste','impressum','datenschutz','andere')
     or p_source is null or p_source not in ('-','direkt','google','suche','andere')
     or p_device is null or p_device not in ('handy','tablet','computer')
  then return; end if;
  insert into public.visits as v (hour, event, page, source, device, n)
    values (date_trunc('hour', now()), p_event, p_page, p_source, p_device, 1)
    on conflict (hour, event, page, source, device) do update set n = v.n + 1;
end $$;
revoke execute on function public.track(text, text, text, text) from public;
grant execute on function public.track(text, text, text, text) to anon, authenticated;

-- Fertige Zahlen für das iPhone-Widget. Für alle lesbar, enthält nur Gesamtsummen und keine Konten.
create function public.visit_stats() returns jsonb
language sql stable security definer set search_path to '' as $$
  with h as (select date_trunc('hour', now()) as cur),
  last as (select v.* from public.visits v, h where v.hour > h.cur - interval '24 hours'),
  prev as (select v.* from public.visits v, h where v.hour > h.cur - interval '48 hours' and v.hour <= h.cur - interval '24 hours')
  select jsonb_build_object(
    'visits', (select coalesce(sum(n), 0) from last where event = 'visit'),
    'before', (select coalesce(sum(n), 0) from prev where event = 'visit'),
    'views',  (select coalesce(sum(n), 0) from last where event = 'view'),
    'quiz',   (select coalesce(sum(n), 0) from last where event = 'quiz_start'),
    'done',   (select coalesce(sum(n), 0) from last where event = 'quiz_done'),
    'google', (select coalesce(sum(n), 0) from last where event = 'visit' and source = 'google'),
    'phone',  (select coalesce(sum(n), 0) from last where event = 'visit' and device = 'handy'),
    'total',  (select coalesce(sum(n), 0) from public.visits where event = 'visit'),
    'hours',  (select jsonb_agg((select coalesce(sum(l.n), 0) from last l where l.event = 'visit' and l.hour = g) order by g)
               from h, generate_series(h.cur - interval '23 hours', h.cur, interval '1 hour') g),
    'days',   (select jsonb_agg((select coalesce(sum(v.n), 0) from public.visits v
                 where v.event = 'visit' and (v.hour at time zone 'Europe/Vienna')::date = d::date) order by d)
               from generate_series((now() at time zone 'Europe/Vienna')::date - 6, (now() at time zone 'Europe/Vienna')::date, interval '1 day') d),
    'pages',  (select coalesce(jsonb_agg(jsonb_build_object('page', page, 'n', n) order by n desc, page), '[]')
               from (select page, sum(n) as n from last where event = 'view' and page not in ('start', 'impressum', 'datenschutz', 'andere')
                     group by page order by 2 desc, 1 limit 5) p))
$$;
revoke execute on function public.visit_stats() from public;
grant execute on function public.visit_stats() to anon, authenticated;

-- Konten, deren Besuche nicht gezählt werden (z. B. das private Konto des Betreibers). Admins zählen ohnehin nie.
-- Eintragen: insert into public.uncounted select id from auth.users where id = '<Benutzer-ID>';
create table public.uncounted (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.uncounted enable row level security;
revoke all on public.uncounted from anon, authenticated;
create function public.is_uncounted() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.uncounted where user_id = auth.uid())
$$;
revoke execute on function public.is_uncounted() from public;
grant execute on function public.is_uncounted() to authenticated;
