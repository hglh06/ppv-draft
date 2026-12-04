-- Repetidos (shiny): no se pueden tradear entre jugadores, solo soltar.
-- Quien suelta un repetido tiene que esperar una semana entera (la siguiente jornada completa)
-- antes de agarrar otro repetido como agente libre.
create table if not exists public.copy_releases (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  pokemon_id uuid not null references public.pokedex(id),
  week int not null,
  created_at timestamptz not null default now()
);
create index if not exists copy_releases_team on public.copy_releases(season_id, team_id);
alter table public.copy_releases enable row level security;
drop policy if exists copy_releases_read on public.copy_releases;
create policy copy_releases_read on public.copy_releases for select using (true);

-- semana desde la que el equipo puede volver a agarrar un repetido (null = ya puede)
create or replace function public.copy_wait_until(p_season uuid, p_team uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when max(week) + 2 > public.current_week(p_season) then max(week) + 2 end
  from public.copy_releases where season_id = p_season and team_id = p_team
$$;
grant execute on function public.copy_wait_until(uuid, uuid) to anon, authenticated;

-- true si alguno de los nombres es un repetido (shiny) en el roster de ese equipo
create or replace function public.has_copy_in(p_season uuid, p_team uuid, p_names jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.rosters ro join public.pokedex p on p.id = ro.pokemon_id
    where ro.season_id = p_season and ro.team_id = p_team and ro.is_copy
      and p.name in (select jsonb_array_elements_text(coalesce(p_names, '[]'::jsonb))))
$$;

-- true si alguno de los nombres, al ficharlo, seria repetido (otro equipo ya lo tiene)
create or replace function public.would_be_copy(p_season uuid, p_team uuid, p_names jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pokedex p join public.rosters ro on ro.pokemon_id = p.id and ro.season_id = p_season and ro.team_id <> p_team
    where p.name in (select jsonb_array_elements_text(coalesce(p_names, '[]'::jsonb))))
$$;

do $mig$
declare d text;
begin
  -- request_trade: no se pueden ofrecer ni pedir repetidos
  select pg_get_functiondef('public.request_trade'::regproc) into d;
  if position('has_copy_in' in d) = 0 then
    if position('va := public.roster_names_points' in d) = 0 then raise exception 'request_trade cambio'; end if;
    d := replace(d, 'va := public.roster_names_points', $t$if public.has_copy_in(v_season, p_team_a, p_give) or public.has_copy_in(v_season, p_team_b, p_receive) then
    raise exception 'Los Pokemon repetidos (shiny) no se pueden tradear; solo se pueden soltar';
  end if;
  va := public.roster_names_points$t$);
    execute d;
  end if;

  -- request_free_agent: espera de una semana despues de soltar un repetido
  select pg_get_functiondef('public.request_free_agent'::regproc) into d;
  if position('copy_wait_until' in d) = 0 then
    if position('select coalesce(fa_used,0) into v_used' in d) = 0 then raise exception 'request_free_agent cambio'; end if;
    d := replace(d, 'select coalesce(fa_used,0) into v_used', $t$if public.would_be_copy(v_season, p_team_id, p_receive) and (public.copy_wait_until(v_season, p_team_id) is not null or public.has_copy_in(v_season, p_team_id, p_give)) then
    raise exception 'Soltaste un repetido: puedes agarrar otro repetido a partir de la semana %', coalesce(public.copy_wait_until(v_season, p_team_id), public.current_week(v_season) + 2);
  end if;
  select coalesce(fa_used,0) into v_used$t$);
    execute d;
  end if;

  -- approve_transaction: mismas reglas al aprobar + registra los repetidos que se sueltan
  select pg_get_functiondef('public.approve_transaction'::regproc) into d;
  if position('copy_releases' in d) = 0 then
    if position('select coalesce(fa_used,0) into v_used' in d) = 0
       or position('delete from public.rosters where team_id = v_tx.team_a and season_id = v_season' in d) = 0
       or position('va := public.roster_names_points' in d) = 0 then raise exception 'approve_transaction cambio'; end if;
    d := replace(d, 'select coalesce(fa_used,0) into v_used', $t$if public.would_be_copy(v_season, v_tx.team_a, v_tx.receive) and (public.copy_wait_until(v_season, v_tx.team_a) is not null or public.has_copy_in(v_season, v_tx.team_a, v_tx.give)) then
        raise exception 'El equipo solto un repetido: puede agarrar otro a partir de la semana %', coalesce(public.copy_wait_until(v_season, v_tx.team_a), v_week + 2);
      end if;
      select coalesce(fa_used,0) into v_used$t$);
    d := replace(d, 'delete from public.rosters where team_id = v_tx.team_a and season_id = v_season', $t$insert into public.copy_releases(season_id, team_id, pokemon_id, week)
        select v_season, v_tx.team_a, ro.pokemon_id, coalesce(v_week, 0) from public.rosters ro join public.pokedex p on p.id = ro.pokemon_id
        where ro.season_id = v_season and ro.team_id = v_tx.team_a and ro.is_copy and p.name in (select jsonb_array_elements_text(coalesce(v_tx.give,'[]'::jsonb)));
      delete from public.rosters where team_id = v_tx.team_a and season_id = v_season$t$);
    d := replace(d, 'va := public.roster_names_points', $t$if public.has_copy_in(v_season, v_tx.team_a, v_tx.give) or public.has_copy_in(v_season, v_tx.team_b, v_tx.receive) then
        raise exception 'Los Pokemon repetidos (shiny) no se pueden tradear';
      end if;
      va := public.roster_names_points$t$);
    execute d;
  end if;
end $mig$;
