-- ── Anonyme Besucherzählung ──────────────────────────────────────
-- Gespeichert werden nur Summen pro Tag (z. B. "31.12., vokabeln, Aufruf, Handy: 12").
-- Keine IP-Adressen, keine Cookies, keine Kennungen, nichts über einzelne Personen.
create table public.visits (
  day    date not null,
  event  text not null,   -- visit = Besuch, view = Seitenaufruf, quiz_start, quiz_done
  page   text not null,
  source text not null,   -- woher ein Besuch kommt (nur bei visit)
  device text not null,
  n      integer not null default 0,
  primary key (day, event, page, source, device)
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
  insert into public.visits as v (day, event, page, source, device, n)
    values ((now() at time zone 'Europe/Vienna')::date, p_event, p_page, p_source, p_device, 1)
    on conflict (day, event, page, source, device) do update set n = v.n + 1;
end $$;
revoke execute on function public.track(text, text, text, text) from public;
grant execute on function public.track(text, text, text, text) to anon, authenticated;
