-- T5: monedas por pronosticos (rangos por % de aciertos) y descanso de Pokemon (opcional).

-- 1) configuracion
alter table public.league_settings
  add column if not exists pred_coins_enabled boolean not null default false,
  add column if not exists pred_coin_tiers jsonb not null default '[{"pct":50,"coins":1},{"pct":75,"coins":2},{"pct":100,"coins":3}]'::jsonb,
  add column if not exists pred_min_picks int not null default 4,
  add column if not exists rest_enabled boolean not null default false,
  add column if not exists rest_after_games int,
  add column if not exists rest_after_faints int,
  add column if not exists rest_series int not null default 1,
  add column if not exists rest_in_playoffs boolean not null default false;

-- 2) monedas por pronosticos: un pago por equipo y jornada (se recalcula si se vuelve a correr)
create unique index if not exists card_ledger_pred_once on public.card_ledger(season_id, team_id, reason) where reason like 'pred_w%';

-- ganador de la serie (las series viejas solo guardan los games)
create or replace function public.match_winner(p_winner text, p_games jsonb) returns text
language sql immutable set search_path = public as $$
  select coalesce(p_winner, (select case when count(*) filter (where g->>'winner'='teamA') > count(*) filter (where g->>'winner'='teamB') then 'teamA'
    when count(*) filter (where g->>'winner'='teamB') > count(*) filter (where g->>'winner'='teamA') then 'teamB' end
    from jsonb_array_elements(coalesce(p_games,'[]'::jsonb)) g));
$$;

create or replace function public.award_pred_coins(p_season uuid, p_week int, p_force boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare v_set public.league_settings; r record; v_coins int; v_pct numeric; v_n int := 0;
begin
  if p_week is null then return 0; end if;
  v_set := public.settings_for(p_season);
  if v_set is null or not v_set.cards_enabled or not v_set.pred_coins_enabled then return 0; end if;
  -- se paga cuando termina toda la jornada (o cuando el admin lo fuerza)
  if not p_force and exists (select 1 from public.matches where season_id = p_season and week = p_week
      and coalesce(stage,'regular') = 'regular' and status <> 'completed') then return 0; end if;
  delete from public.card_ledger where season_id = p_season and reason = 'pred_w' || p_week;
  for r in
    select t.id as team_id, count(*)::int as total,
      count(*) filter (where (p.pick = 'a' and public.match_winner(m.winner, m.games) = 'teamA') or (p.pick = 'b' and public.match_winner(m.winner, m.games) = 'teamB'))::int as hits
    from public.predictions p
    join public.matches m on m.id = p.match_id and m.status = 'completed' and m.week = p_week and coalesce(m.stage,'regular') = 'regular'
    join public.teams t on t.user_id = p.user_id
    join public.season_teams st on st.team_id = t.id and st.season_id = p_season
    where p.season_id = p_season
      and t.id is distinct from m.team_a and t.id is distinct from m.team_b   -- tu propia serie no cuenta
    group by t.id
  loop
    if r.total < greatest(v_set.pred_min_picks, 1) then continue; end if;
    v_pct := r.hits * 100.0 / r.total;
    v_coins := null;
    select (x->>'coins')::int into v_coins from jsonb_array_elements(coalesce(v_set.pred_coin_tiers,'[]'::jsonb)) x
    where (x->>'pct')::numeric <= v_pct order by (x->>'pct')::numeric desc limit 1;
    if coalesce(v_coins, 0) <= 0 then continue; end if;
    insert into public.card_ledger(season_id, team_id, delta, reason, note)
    values (p_season, r.team_id, v_coins, 'pred_w' || p_week, format('Pronosticos jornada %s: %s/%s (%s%%)', p_week, r.hits, r.total, round(v_pct)));
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create or replace function public.admin_pay_pred_coins(p_season uuid, p_week int) returns int
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_perm('season.manage');
  return public.award_pred_coins(p_season, p_week, true);
end $$;

create or replace function public.trg_match_coins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    perform public.award_loss_coins(new.id);
    if coalesce(new.stage,'regular') = 'regular' and new.week is not null then
      perform public.award_pred_coins(new.season_id, new.week, false);
    end if;
  end if;
  return new;
end $$;

-- 3) descanso: tras X games jugados o X faints, el Pokemon se pierde las siguientes N series de su equipo
create table if not exists public.pokemon_rests (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  roster_id uuid,
  pokemon_id uuid references public.pokedex(id),
  pokemon_name text not null,
  match_id uuid references public.matches(id) on delete set null,
  reason text not null check (reason in ('games','faints')),
  games_total int not null,      -- totales del Pokemon en ese momento (el contador arranca de aqui)
  faints_total int not null,
  release_after int not null,    -- vuelve cuando su equipo complete esta cantidad de series
  created_at timestamptz not null default now(),
  unique (match_id, roster_id)
);
create index if not exists pokemon_rests_roster_idx on public.pokemon_rests(roster_id, created_at desc);
alter table public.pokemon_rests enable row level security;
drop policy if exists "public read pokemon_rests" on public.pokemon_rests;
create policy "public read pokemon_rests" on public.pokemon_rests for select using (true);
drop policy if exists "manage pokemon_rests" on public.pokemon_rests;
create policy "manage pokemon_rests" on public.pokemon_rests for all using (public.has_perm('season.manage')) with check (public.has_perm('season.manage'));

create or replace function public.team_series_done(p_season uuid, p_team uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.matches where season_id = p_season and status = 'completed' and (team_a = p_team or team_b = p_team);
$$;

-- estado de descanso de cada Pokemon de los rosters (contador desde su ultimo descanso; se reinicia si cambia de equipo)
create or replace function public.rest_status(p_season uuid)
returns table(roster_id uuid, team_id uuid, pokemon_id uuid, pokemon_name text, games_since int, faints_since int, resting boolean, series_left int)
language sql stable security definer set search_path = public as $$
  with s as (select * from public.league_settings where season_id = p_season limit 1),
  lr as (select distinct on (r.roster_id) r.* from public.pokemon_rests r where r.season_id = p_season order by r.roster_id, r.created_at desc),
  tot as (select ps.roster_id, count(*)::int g, coalesce(sum(ps.deaths),0)::int f from public.pokemon_stats ps cross join s
          where ps.season_id = p_season and (s.rest_in_playoffs or ps.stage = 'regular') group by ps.roster_id)
  select ro.id, ro.team_id, ro.pokemon_id, pd.name,
    coalesce(tot.g,0) - coalesce(lr.games_total,0), coalesce(tot.f,0) - coalesce(lr.faints_total,0),
    coalesce(lr.release_after > public.team_series_done(p_season, ro.team_id), false),
    greatest(coalesce(lr.release_after - public.team_series_done(p_season, ro.team_id), 0), 0)
  from public.rosters ro join public.pokedex pd on pd.id = ro.pokemon_id
  left join tot on tot.roster_id = ro.id left join lr on lr.roster_id = ro.id
  where ro.season_id = p_season;
$$;

create or replace function public.process_rests(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_m record; v_set public.league_settings; r record; v_g int; v_f int; v_lg int; v_lf int; v_reason text; v_out jsonb := '[]'::jsonb; v_id uuid;
begin
  select * into v_m from public.matches where id = p_match_id;
  if not found then return v_out; end if;
  v_set := public.settings_for(v_m.season_id);
  if v_set is null or not v_set.rest_enabled then return v_out; end if;
  if coalesce(v_set.rest_after_games,0) <= 0 and coalesce(v_set.rest_after_faints,0) <= 0 then return v_out; end if;
  if coalesce(v_m.stage,'regular') <> 'regular' and not v_set.rest_in_playoffs then return v_out; end if;
  for r in
    select ro.id, ro.team_id, ro.pokemon_id, pd.name from public.rosters ro join public.pokedex pd on pd.id = ro.pokemon_id
    where ro.season_id = v_m.season_id and ro.team_id in (v_m.team_a, v_m.team_b)
      and exists (select 1 from public.pokemon_stats ps where ps.match_id = p_match_id and ps.roster_id = ro.id)
  loop
    select count(*), coalesce(sum(deaths),0) into v_g, v_f from public.pokemon_stats ps
    where ps.roster_id = r.id and (v_set.rest_in_playoffs or ps.stage = 'regular');
    v_lg := null; v_lf := null;
    select games_total, faints_total into v_lg, v_lf from public.pokemon_rests where roster_id = r.id order by created_at desc limit 1;
    v_lg := coalesce(v_lg, 0); v_lf := coalesce(v_lf, 0);
    v_reason := case
      when coalesce(v_set.rest_after_games,0) > 0 and v_g - v_lg >= v_set.rest_after_games then 'games'
      when coalesce(v_set.rest_after_faints,0) > 0 and v_f - v_lf >= v_set.rest_after_faints then 'faints' end;
    if v_reason is null then continue; end if;
    v_id := null;
    insert into public.pokemon_rests(season_id, team_id, roster_id, pokemon_id, pokemon_name, match_id, reason, games_total, faints_total, release_after)
    values (v_m.season_id, r.team_id, r.id, r.pokemon_id, r.name, p_match_id, v_reason, v_g, v_f,
            public.team_series_done(v_m.season_id, r.team_id) + greatest(v_set.rest_series, 1))
    on conflict (match_id, roster_id) do nothing returning id into v_id;
    if v_id is not null then v_out := v_out || jsonb_build_object('team_id', r.team_id, 'pokemon', r.name, 'reason', v_reason); end if;
  end loop;
  return v_out;
end $$;

-- 4) reportes: los que descansan no pueden jugar; al aprobar se revisan escapes y descansos
create or replace function public.submit_report(p_match_id uuid, p_games jsonb, p_team_a_data jsonb, p_team_b_data jsonb, p_winner text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_match record; v_id uuid; v_team uuid := public.my_team_id(); v_set public.league_settings; v_bad text;
begin
  select * into v_match from public.matches where id = p_match_id;
  if not found then raise exception 'Serie no encontrada'; end if;
  if not public.has_perm('results.approve') and (v_team is null or v_team not in (v_match.team_a, v_match.team_b) or not public.has_perm('team.play')) then
    raise exception 'Solo los trainers de esta serie pueden reportarla';
  end if;
  if v_match.status = 'completed' then raise exception 'Esta serie ya tiene resultado'; end if;
  if p_winner not in ('teamA','teamB') then raise exception 'Ganador invalido'; end if;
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

create or replace function public.approve_report(p_report_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_report record; v_match record; v_games jsonb; v_season uuid;
begin
  perform public.require_perm('results.approve');
  select * into v_report from public.reports where id = p_report_id for update;
  if not found then raise exception 'Reporte no encontrado'; end if;
  if v_report.status = 'approved' then raise exception 'Este reporte ya fue aprobado'; end if;
  select * into v_match from public.matches where id = v_report.match_id for update;
  if not found then raise exception 'Serie no encontrada'; end if;
  if v_report.winner not in ('teamA','teamB') then raise exception 'Ganador invalido'; end if;
  v_season := coalesce(v_match.season_id, v_report.season_id, public.active_season_id());
  select coalesce(jsonb_agg(jsonb_build_object('game', ord, 'winner', g->>'winner', 'replay', g->>'replay') order by ord), '[]'::jsonb)
  into v_games from jsonb_array_elements(coalesce(v_report.games,'[]'::jsonb)) with ordinality x(g, ord);
  -- primero las stats, despues el cambio de estado (asi el trigger de monedas y los descansos ya las ven)
  delete from public.pokemon_stats where match_id = v_match.id;
  insert into public.pokemon_stats(season_id, match_id, report_id, week, stage, team_id, pokemon_id, pokemon_name, roster_id, game, kills, deaths)
  select v_season, v_match.id, v_report.id, v_match.week, coalesce(v_match.stage,'regular'), tid, pd.id, mon->>'name',
    (select ro.id from public.rosters ro where ro.team_id = tid and ro.season_id = v_season and ro.pokemon_id = pd.id limit 1),
    (g->>'game')::int, coalesce((g->>'kills')::int,0), coalesce((g->>'deaths')::int,0)
  from (values (v_match.team_a, v_report.team_a_data), (v_match.team_b, v_report.team_b_data)) side(tid, data)
  cross join lateral jsonb_array_elements(coalesce(side.data,'[]'::jsonb)) mon
  cross join lateral jsonb_array_elements(coalesce(mon->'games','[]'::jsonb)) g
  left join public.pokedex pd on pd.name = mon->>'name';
  update public.matches set status = 'completed', games = v_games, replays = coalesce(v_report.replays,'[]'::jsonb),
    winner = v_report.winner, season_id = v_season where id = v_match.id;
  update public.reports set status = 'rejected', reviewed_at = now() where match_id = v_match.id and id <> p_report_id and status = 'pending';
  update public.reports set status = 'approved', reviewed_at = now(), season_id = v_season where id = p_report_id;
  return jsonb_build_object('rests', public.process_rests(v_match.id), 'escapes', public.process_escapes(v_match.id));
end $$;

revoke execute on function public.award_pred_coins(uuid,int,boolean) from public, anon, authenticated;
revoke execute on function public.process_rests(uuid) from public, anon, authenticated;
revoke execute on function public.trg_match_coins() from public, anon, authenticated;
