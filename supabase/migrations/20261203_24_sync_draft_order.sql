-- El orden del draft siempre incluye a todos los equipos inscritos.
-- Mientras el draft no empiece: los equipos nuevos se agregan al final (entre ellos en orden al azar)
-- y los que se dan de baja se quitan. Si todavia no hay orden guardado, no hace nada.
create or replace function public.sync_draft_order(p_season uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_fmt text; v_ids uuid[]; v_old uuid[];
begin
  if exists (select 1 from public.draft_picks where season_id = p_season) then return null; end if;
  if exists (select 1 from public.draft_state where season_id = p_season and is_active) then return null; end if;
  select array_agg(team_id order by draft_position) into v_old from public.draft_order where season_id = p_season;
  if v_old is null then return 0; end if;
  select coalesce(season_format, 'conferences') into v_fmt from public.league_settings where season_id = p_season limit 1;
  with ins as (select st.team_id from public.season_teams st where st.season_id = p_season and (coalesce(v_fmt, 'conferences') <> 'conferences' or st.conference_id is not null)),
  keep as (select o.team_id, o.draft_position::numeric p from public.draft_order o join ins using (team_id) where o.season_id = p_season),
  extra as (select i.team_id, (100000 + row_number() over (order by random()))::numeric p from ins i where not exists (select 1 from keep k where k.team_id = i.team_id))
  select array_agg(team_id order by p) into v_ids from (select * from keep union all select * from extra) x;
  if v_ids is not distinct from v_old then return coalesce(array_length(v_ids, 1), 0); end if;
  delete from public.draft_order where season_id = p_season;
  insert into public.draft_order(season_id, team_id, draft_position)
    select p_season, t, ord from unnest(coalesce(v_ids, '{}'::uuid[])) with ordinality u(t, ord);
  return coalesce(array_length(v_ids, 1), 0);
end $$;

create or replace function public.trg_sync_draft_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.sync_draft_order(coalesce(new.season_id, old.season_id));
  return null;
end $$;
drop trigger if exists sync_draft_order on public.season_teams;
create trigger sync_draft_order after insert or delete or update of conference_id on public.season_teams
  for each row execute function public.trg_sync_draft_order();

-- al iniciar el draft tambien se sincroniza
do $mig$
declare d text;
begin
  select pg_get_functiondef('public.start_draft'::regproc) into d;
  if position('select team_id into v_first from public.draft_order' in d) = 0 then raise exception 'start_draft cambio'; end if;
  if position('sync_draft_order' in d) = 0 then
    execute replace(d, 'select team_id into v_first from public.draft_order', 'perform public.sync_draft_order(v_season);
  select team_id into v_first from public.draft_order');
  end if;
end $mig$;

select public.sync_draft_order(public.active_season_id());
