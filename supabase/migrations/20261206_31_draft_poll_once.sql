-- Encuesta del draft: un solo voto por equipo (sin cambios), sin conteo publico,
-- resultados publicos solo cuando votaron todos los equipos de la temporada (o si el comisionado la cierra).
create unique index if not exists draft_votes_one_per_team on public.draft_votes(season_id, voter_team);

create or replace function public.draft_poll_complete(p_season uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select (select count(distinct d.voter_team) from public.draft_votes d
            join public.season_teams st on st.season_id = d.season_id and st.team_id = d.voter_team
           where d.season_id = coalesce(p_season, public.active_season_id()))
       >= (select count(*) from public.season_teams where season_id = coalesce(p_season, public.active_season_id()))
     and exists (select 1 from public.season_teams where season_id = coalesce(p_season, public.active_season_id()));
$$;

create or replace function public.cast_draft_vote(p_best uuid, p_worst uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_team uuid := public.my_team_id(); v_state text;
begin
  if auth.uid() is null then raise exception 'Inicia sesion para votar'; end if;
  select draft_poll into v_state from public.league_settings where season_id = v_season;
  if v_state is distinct from 'open' then raise exception 'La encuesta del draft no esta abierta'; end if;
  if v_team is null or not exists (select 1 from public.season_teams where season_id = v_season and team_id = v_team) then
    raise exception 'Solo los entrenadores de la liga pueden votar'; end if;
  if exists (select 1 from public.draft_votes where season_id = v_season and (voter = auth.uid() or voter_team = v_team)) then
    raise exception 'Tu equipo ya voto en esta encuesta'; end if;
  if p_best is null or p_worst is null then raise exception 'Elige el mejor y el peor draft'; end if;
  if p_best = p_worst then raise exception 'El mejor y el peor draft deben ser equipos distintos'; end if;
  if p_best = v_team or p_worst = v_team then raise exception 'No puedes votar por tu propio equipo'; end if;
  if (select count(*) from public.season_teams where season_id = v_season and team_id in (p_best, p_worst)) <> 2 then
    raise exception 'Equipo no valido'; end if;
  insert into public.draft_votes(season_id, voter, voter_team, best_team, worst_team)
  values (v_season, auth.uid(), v_team, p_best, p_worst);
end $$;

create or replace function public.draft_poll_results(p_season uuid default null)
returns table(team_id uuid, best int, worst int, voters int)
language plpgsql stable security definer set search_path = public as $$
declare v_season uuid := coalesce(p_season, public.active_season_id()); v_state text; v_n int;
begin
  select draft_poll into v_state from public.league_settings where season_id = v_season;
  if v_state is null then return; end if;
  if v_state <> 'closed' and not public.draft_poll_complete(v_season) and not public.has_perm('draft.manage') then return; end if;
  select count(*) into v_n from public.draft_votes where season_id = v_season;
  return query
    select st.team_id,
      (select count(*) from public.draft_votes d where d.season_id = v_season and d.best_team = st.team_id)::int,
      (select count(*) from public.draft_votes d where d.season_id = v_season and d.worst_team = st.team_id)::int,
      v_n
    from public.season_teams st where st.season_id = v_season;
end $$;

-- el conteo de votos solo lo ve el comisionado
create or replace function public.draft_poll_count(p_season uuid default null)
returns int language sql stable security definer set search_path = public as $$
  select case when public.has_perm('draft.manage') then (select count(*)::int from public.draft_votes where season_id = coalesce(p_season, public.active_season_id())) end;
$$;

grant execute on function public.draft_poll_complete(uuid) to anon, authenticated;
