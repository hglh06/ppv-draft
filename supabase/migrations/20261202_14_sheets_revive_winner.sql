-- T5: team sheets con plazo (prorroga si usaste carta de Informacion) y "Listo para jugar",
-- objeto Revivir en el Emporio y reporte solo por el ganador.

-- 1) configuracion
alter table public.league_settings
  add column if not exists sheets_enabled boolean not null default false,
  add column if not exists sheet_deadline interval not null default interval '4 days 23 hours 59 minutes',   -- desde el lunes 00:00 CDMX de la jornada
  add column if not exists sheet_deadline_info interval not null default interval '5 days 12 hours',          -- si usaste carta de Informacion esa jornada
  add column if not exists revive_price int,                 -- null = no se vende
  add column if not exists revive_max_per_team int;          -- null = sin tope

-- lunes (00:00 CDMX) de una jornada: el revelado de la jornada 1 marca la semana 1
create or replace function public.week_monday(p_season uuid, p_week int) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (date_trunc('day', (s.schedule_start + make_interval(days => 7 * (greatest(p_week,1) - 1))) at time zone 'America/Mexico_City')) at time zone 'America/Mexico_City'
  from public.league_settings s where s.season_id = p_season and s.schedule_start is not null limit 1;
$$;

create or replace function public.used_info_card(p_season uuid, p_team uuid, p_week int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.card_hand h join public.card_defs d on d.id = h.card_id
    where h.season_id = p_season and h.team_id = p_team and h.status = 'used' and h.used_week = p_week and d.category = 'info');
$$;

-- plazo para subir el team sheet de una serie (null = sin plazo)
create or replace function public.sheet_deadline(p_match uuid, p_team uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select public.week_monday(m.season_id, m.week)
       + case when public.used_info_card(m.season_id, p_team, m.week) then s.sheet_deadline_info else s.sheet_deadline end
  from public.matches m join public.league_settings s on s.season_id = m.season_id
  where m.id = p_match and m.week is not null limit 1;
$$;

-- 2) team sheets
create table if not exists public.team_sheets (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  paste text,
  image_path text,
  ready boolean not null default false,
  ready_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (match_id, team_id)
);
alter table public.team_sheets enable row level security;

create or replace function public.sheets_open(p_match uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.team_sheets where match_id = p_match and ready) >= 2;
$$;

drop policy if exists "read team_sheets" on public.team_sheets;
create policy "read team_sheets" on public.team_sheets for select using (
  team_id = public.my_team_id() or public.has_perm('results.approve') or public.sheets_open(match_id));
drop policy if exists "staff write team_sheets" on public.team_sheets;
create policy "staff write team_sheets" on public.team_sheets for all using (public.has_perm('results.approve')) with check (public.has_perm('results.approve'));

-- estado de los sheets de una serie (sin contenido): quien subio y quien esta listo
create or replace function public.sheet_status(p_match uuid)
returns table(team_id uuid, uploaded boolean, ready boolean, deadline timestamptz)
language sql stable security definer set search_path = public as $$
  select t.tid, (ts.paste is not null or ts.image_path is not null), coalesce(ts.ready, false), public.sheet_deadline(p_match, t.tid)
  from public.matches m cross join lateral (values (m.team_a), (m.team_b)) t(tid)
  left join public.team_sheets ts on ts.match_id = m.id and ts.team_id = t.tid
  where m.id = p_match and t.tid is not null;
$$;

create or replace function public.save_team_sheet(p_match uuid, p_paste text, p_image_path text, p_team uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_m record; v_team uuid; v_staff boolean := public.has_perm('results.approve'); v_dl timestamptz; v_set public.league_settings;
begin
  select * into v_m from public.matches where id = p_match;
  if not found then raise exception 'Serie no encontrada'; end if;
  v_team := case when v_staff and p_team is not null then p_team else public.my_team_id() end;
  if v_team is null or v_team not in (v_m.team_a, v_m.team_b) then raise exception 'Solo los trainers de esta serie suben team sheet'; end if;
  if not v_staff and not public.has_perm('team.play') then raise exception 'No autorizado'; end if;
  v_set := public.settings_for(v_m.season_id);
  if not v_set.sheets_enabled and not v_staff then raise exception 'Los team sheets no estan activos en esta temporada'; end if;
  if v_m.status = 'completed' then raise exception 'Esta serie ya se jugo'; end if;
  if public.sheets_open(p_match) and not v_staff then raise exception 'Los dos ya estan listos: los team sheets quedaron cerrados'; end if;
  v_dl := public.sheet_deadline(p_match, v_team);
  if not v_staff and v_dl is not null and now() > v_dl then
    raise exception 'Se cerro el plazo para subir tu equipo (%)', to_char(v_dl at time zone 'America/Mexico_City', 'DD/MM HH24:MI');
  end if;
  if nullif(trim(coalesce(p_paste,'')), '') is null and nullif(p_image_path, '') is null then raise exception 'Pega tu equipo de Showdown o sube una imagen'; end if;
  if p_image_path is not null and p_image_path not like v_m.season_id || '/' || v_team || '/%' then raise exception 'Imagen invalida'; end if;
  insert into public.team_sheets(season_id, match_id, team_id, paste, image_path, ready, ready_at, updated_at)
  values (v_m.season_id, p_match, v_team, nullif(trim(coalesce(p_paste,'')), ''), nullif(p_image_path, ''), false, null, now())
  on conflict (match_id, team_id) do update set paste = excluded.paste, image_path = excluded.image_path, ready = false, ready_at = null, updated_at = now();
end $$;

create or replace function public.set_sheet_ready(p_match uuid, p_ready boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_team uuid := public.my_team_id(); v_m record;
begin
  select * into v_m from public.matches where id = p_match;
  if not found then raise exception 'Serie no encontrada'; end if;
  if v_team is null or v_team not in (v_m.team_a, v_m.team_b) or not public.has_perm('team.play') then raise exception 'Solo los trainers de esta serie'; end if;
  if public.sheets_open(p_match) then return true; end if;
  if not exists (select 1 from public.team_sheets where match_id = p_match and team_id = v_team and (paste is not null or image_path is not null)) then
    raise exception 'Primero sube tu team sheet';
  end if;
  update public.team_sheets set ready = p_ready, ready_at = case when p_ready then now() end where match_id = p_match and team_id = v_team;
  return public.sheets_open(p_match);
end $$;

-- imagenes privadas: carpeta temporada/equipo/archivo
insert into storage.buckets (id, name, public) values ('teamsheets', 'teamsheets', false) on conflict (id) do nothing;
create or replace function public.sheet_image_visible(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_perm('results.approve')
      or (split_part(p_name, '/', 2) = public.my_team_id()::text)
      or exists (select 1 from public.team_sheets ts where ts.image_path = p_name and public.sheets_open(ts.match_id));
$$;
drop policy if exists "teamsheets read" on storage.objects;
create policy "teamsheets read" on storage.objects for select using (bucket_id = 'teamsheets' and public.sheet_image_visible(name));
drop policy if exists "teamsheets upload" on storage.objects;
create policy "teamsheets upload" on storage.objects for insert with check (bucket_id = 'teamsheets' and auth.uid() is not null
  and (split_part(name, '/', 2) = public.my_team_id()::text or public.has_perm('results.approve')));

-- 3) Revivir: objeto del Emporio que cancela un descanso
alter table public.pokemon_rests add column if not exists revived_at timestamptz;

create table if not exists public.team_items (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  item text not null check (item in ('revive')),
  status text not null default 'held' check (status in ('held','used','discarded')),
  price int not null default 0,
  rest_id uuid references public.pokemon_rests(id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.team_items enable row level security;
drop policy if exists "read team_items" on public.team_items;
create policy "read team_items" on public.team_items for select using (true);
drop policy if exists "manage team_items" on public.team_items;
create policy "manage team_items" on public.team_items for all using (public.has_perm('season.manage')) with check (public.has_perm('season.manage'));

create or replace function public.buy_revive() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_team uuid := public.my_team_id(); v_set public.league_settings; v_id uuid;
begin
  if v_team is null or not public.has_perm('team.play') then raise exception 'Necesitas un equipo para comprar'; end if;
  perform 1 from public.teams where id = v_team for update;
  v_set := public.settings_for(v_season);
  if v_set is null or not v_set.cards_enabled then raise exception 'El Emporio esta cerrado en esta temporada'; end if;
  if v_set.revive_price is null then raise exception 'Revivir no esta a la venta'; end if;
  if v_set.revive_max_per_team is not null and (select count(*) from public.team_items where season_id = v_season and team_id = v_team and item = 'revive' and status <> 'discarded') >= v_set.revive_max_per_team then
    raise exception 'Solo puedes comprar % Revivir por temporada', v_set.revive_max_per_team;
  end if;
  if public.card_balance(v_season, v_team) < v_set.revive_price then raise exception 'No te alcanza: cuesta % monedas', v_set.revive_price; end if;
  insert into public.team_items(season_id, team_id, item, price) values (v_season, v_team, 'revive', v_set.revive_price) returning id into v_id;
  insert into public.card_ledger(season_id, team_id, delta, reason, note) values (v_season, v_team, -v_set.revive_price, 'purchase', 'Revivir');
  return jsonb_build_object('item_id', v_id, 'balance', public.card_balance(v_season, v_team));
end $$;

create or replace function public.use_revive(p_rest uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_r public.pokemon_rests; v_item uuid; v_staff boolean := public.has_perm('season.manage');
begin
  select * into v_r from public.pokemon_rests where id = p_rest for update;
  if not found then raise exception 'Descanso no encontrado'; end if;
  if not v_staff and (v_r.team_id is distinct from public.my_team_id() or not public.has_perm('team.play')) then raise exception 'No autorizado'; end if;
  if v_r.release_after <= public.team_series_done(v_r.season_id, v_r.team_id) then raise exception 'Ese Pokemon ya no esta descansando'; end if;
  select id into v_item from public.team_items where season_id = v_r.season_id and team_id = v_r.team_id and item = 'revive' and status = 'held' order by created_at limit 1 for update;
  if v_item is null then raise exception 'No tienes Revivir'; end if;
  update public.team_items set status = 'used', rest_id = p_rest, used_at = now() where id = v_item;
  update public.pokemon_rests set release_after = public.team_series_done(v_r.season_id, v_r.team_id), revived_at = now() where id = p_rest;
end $$;

-- rest_status con el id del descanso vigente (para poder revivir)
drop function if exists public.rest_status(uuid);
create or replace function public.rest_status(p_season uuid)
returns table(roster_id uuid, team_id uuid, pokemon_id uuid, pokemon_name text, games_since int, faints_since int, resting boolean, series_left int, rest_id uuid)
language sql stable security definer set search_path = public as $$
  with s as (select * from public.league_settings where season_id = p_season limit 1),
  lr as (select distinct on (r.roster_id) r.* from public.pokemon_rests r where r.season_id = p_season order by r.roster_id, r.created_at desc),
  tot as (select ps.roster_id, count(*)::int g, coalesce(sum(ps.deaths),0)::int f from public.pokemon_stats ps cross join s
          where ps.season_id = p_season and (s.rest_in_playoffs or ps.stage = 'regular') group by ps.roster_id)
  select ro.id, ro.team_id, ro.pokemon_id, pd.name,
    coalesce(tot.g,0) - coalesce(lr.games_total,0), coalesce(tot.f,0) - coalesce(lr.faints_total,0),
    coalesce(lr.release_after > public.team_series_done(p_season, ro.team_id), false),
    greatest(coalesce(lr.release_after - public.team_series_done(p_season, ro.team_id), 0), 0),
    case when lr.release_after > public.team_series_done(p_season, ro.team_id) then lr.id end
  from public.rosters ro join public.pokedex pd on pd.id = ro.pokemon_id
  left join tot on tot.roster_id = ro.id left join lr on lr.roster_id = ro.id
  where ro.season_id = p_season;
$$;

-- 4) el ganador da de alta la victoria (el staff puede reportar cualquiera)
create or replace function public.submit_report(p_match_id uuid, p_games jsonb, p_team_a_data jsonb, p_team_b_data jsonb, p_winner text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_match record; v_id uuid; v_team uuid := public.my_team_id(); v_set public.league_settings; v_bad text; v_staff boolean := public.has_perm('results.approve');
begin
  select * into v_match from public.matches where id = p_match_id;
  if not found then raise exception 'Serie no encontrada'; end if;
  if not v_staff and (v_team is null or v_team not in (v_match.team_a, v_match.team_b) or not public.has_perm('team.play')) then
    raise exception 'Solo los trainers de esta serie pueden reportarla';
  end if;
  if v_match.status = 'completed' then raise exception 'Esta serie ya tiene resultado'; end if;
  if p_winner not in ('teamA','teamB') then raise exception 'Ganador invalido'; end if;
  if not v_staff and v_team is distinct from (case p_winner when 'teamA' then v_match.team_a else v_match.team_b end) then
    raise exception 'El ganador es quien da de alta la victoria';
  end if;
  v_set := public.settings_for(v_match.season_id);
  if v_set.rest_enabled and (coalesce(v_match.stage,'regular') = 'regular' or v_set.rest_in_playoffs) then
    select string_agg(rs.pokemon_name, ', ') into v_bad from public.rest_status(v_match.season_id) rs
    where rs.resting and (
      (rs.team_id = v_match.team_a and rs.pokemon_name in (select x->>'name' from jsonb_array_elements(coalesce(p_team_a_data,'[]'::jsonb)) x))
      or (rs.team_id = v_match.team_b and rs.pokemon_name in (select x->>'name' from jsonb_array_elements(coalesce(p_team_b_data,'[]'::jsonb)) x)));
    if v_bad is not null then raise exception 'Estos Pokemon estan descansando y no pueden jugar esta serie: %', v_bad; end if;
  end if;
  insert into public.reports(match_id, games, replays, team_a_data, team_b_data, winner, status, season_id, submitted_by)
  values (p_match_id, p_games, (select coalesce(jsonb_agg(g->'replay'),'[]'::jsonb) from jsonb_array_elements(p_games) g),
          p_team_a_data, p_team_b_data, p_winner, 'pending', v_match.season_id, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
