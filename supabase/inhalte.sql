-- ── Lerninhalte, Meldungen und Admins in Supabase ────────────────
-- Zum Nachschlagen: so ist die Datenbank angelegt (schon ausgeführt am 29.12.2026).
-- Grundsatz:
--   • Lerninhalte darf jeder lesen, aber nur ein Admin ändern.
--   • Entwürfe sehen und ändern nur Admins.
--   • Fehler melden darf jeder; lesen, erledigen und löschen nur Admins.
--   • Admin ist, wer eine Zeile in public.admins hat. Weitere Admins ernennt nur der Haupt-Admin ('super').

-- ── Admins ───────────────────────────────────────────────────
create table public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null default 'admin' check (role in ('super','admin')),
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;      -- absichtlich ohne Policy: Zugriff nur über Funktionen
revoke all on public.admins from anon, authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create function public.my_role() returns text
language sql stable security definer set search_path to '' as $$
  select role from public.admins where user_id = auth.uid()
$$;

-- alter Name, wird von remove_profile benutzt: Moderator = Admin
create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create function public.admin_list()
returns table (user_id uuid, nickname text, email text, role text)
language plpgsql stable security definer set search_path to '' as $$
begin
  if public.my_role() is distinct from 'super' then raise exception 'forbidden'; end if;
  return query
    select a.user_id, p.nickname, u.email::text, a.role
    from public.admins a
    join auth.users u on u.id = a.user_id
    left join public.profiles p on p.user_id = a.user_id
    order by (a.role = 'super') desc, lower(coalesce(p.nickname, u.email));
end $$;

create function public.add_admin(p_nickname text) returns void
language plpgsql security definer set search_path to '' as $$
declare v_id uuid;
begin
  if public.my_role() is distinct from 'super' then raise exception 'forbidden'; end if;
  select user_id into v_id from public.profiles where lower(nickname) = lower(btrim(coalesce(p_nickname, '')));
  if v_id is null then raise exception 'not_found'; end if;
  insert into public.admins (user_id, role) values (v_id, 'admin') on conflict (user_id) do nothing;
  if not found then raise exception 'already_admin'; end if;
end $$;

create function public.remove_admin(p_user uuid) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if public.my_role() is distinct from 'super' then raise exception 'forbidden'; end if;
  delete from public.admins where user_id = p_user and role <> 'super';
  if not found then raise exception 'not_found'; end if;
end $$;

-- ── Lerninhalte: ein Datensatz pro Dokument ──────────────────
create table public.content (
  collection text not null check (collection in
    ('tables_vokabel','drafts_vokabel','tables_pronomen','drafts_pronomen','goetter','unregelmaessige')),
  id         text not null check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  data       jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
alter table public.content enable row level security;
revoke all on public.content from anon, authenticated;
grant select on public.content to anon, authenticated;
grant insert, update, delete on public.content to authenticated;

create policy "Lerninhalte lesen alle" on public.content for select to anon, authenticated
  using (collection in ('tables_vokabel','tables_pronomen','goetter','unregelmaessige'));
create policy "Admins lesen auch Entwürfe" on public.content for select to authenticated
  using ((select public.is_admin()));
create policy "Admins legen an" on public.content for insert to authenticated
  with check ((select public.is_admin()));
create policy "Admins ändern" on public.content for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins löschen" on public.content for delete to authenticated
  using ((select public.is_admin()));

create function public.touch_updated_at() returns trigger
language plpgsql set search_path to '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger content_touch before update on public.content
  for each row execute function public.touch_updated_at();

-- einzelne Felder ändern, der Rest des Dokuments bleibt (läuft mit den Rechten des Aufrufers)
create function public.content_patch(p_collection text, p_id text, p_patch jsonb) returns jsonb
language plpgsql security invoker set search_path to '' as $$
declare v jsonb;
begin
  update public.content set data = data || p_patch
    where collection = p_collection and id = p_id returning data into v;
  if v is null then raise exception 'not_found'; end if;
  return v;
end $$;

-- ── Fehlermeldungen ──────────────────────────────────────────
create table public.reports (
  id               text primary key default gen_random_uuid()::text,
  message          text not null check (char_length(message) between 1 and 2000),
  category         text check (char_length(category) <= 40),
  context          text check (char_length(context) <= 1000),
  "encodedContext" text check (char_length("encodedContext") <= 1000),
  "timestamp"      bigint not null default (extract(epoch from now()) * 1000)::bigint,
  read             boolean not null default false
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant insert (message, category, context, "encodedContext") on public.reports to anon, authenticated;
grant select, delete on public.reports to authenticated;
grant update (read) on public.reports to authenticated;
create policy "Melden dürfen alle" on public.reports for insert to anon, authenticated
  with check (read = false);
create policy "Admins lesen Meldungen" on public.reports for select to authenticated
  using ((select public.is_admin()));
create policy "Admins erledigen Meldungen" on public.reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins löschen Meldungen" on public.reports for delete to authenticated
  using ((select public.is_admin()));

-- ── Funktionsrechte ──────────────────────────────────────────
revoke execute on function public.is_admin(), public.my_role(), public.admin_list(), public.add_admin(text),
  public.remove_admin(uuid), public.content_patch(text, text, jsonb), public.touch_updated_at() from public, anon, authenticated;
grant execute on function public.is_admin(), public.my_role(), public.admin_list(), public.add_admin(text),
  public.remove_admin(uuid), public.content_patch(text, text, jsonb) to authenticated;

-- ── Admins erscheinen nicht in der Rangliste ─────────────────
-- profiles.hidden wird automatisch gesetzt; andere sehen versteckte Profile nicht, man selbst schon.
alter table public.profiles add column hidden boolean not null default false;

create function public.sync_admin_hidden() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if tg_table_name = 'profiles' then
    new.hidden := exists (select 1 from public.admins where user_id = new.user_id);
    return new;
  end if;
  update public.profiles set hidden = (tg_op = 'INSERT')
    where user_id = case when tg_op = 'INSERT' then new.user_id else old.user_id end;
  return null;
end $$;
revoke execute on function public.sync_admin_hidden() from public, anon, authenticated;

create trigger profiles_hidden before insert on public.profiles
  for each row execute function public.sync_admin_hidden();
create trigger admins_hidden after insert or delete on public.admins
  for each row execute function public.sync_admin_hidden();

update public.profiles set hidden = true where user_id in (select user_id from public.admins);

alter policy "Rangliste ist öffentlich" on public.profiles
  using (not hidden or user_id = (select auth.uid()));
