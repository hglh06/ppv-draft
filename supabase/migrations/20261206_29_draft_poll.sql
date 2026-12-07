-- Encuesta: mejor y peor draft de la temporada (un voto por entrenador; resultados publicos al cerrarla)
alter table public.league_settings add column if not exists draft_poll text;
alter table public.league_settings drop constraint if exists league_settings_draft_poll_chk;
alter table public.league_settings add constraint league_settings_draft_poll_chk check (draft_poll is null or draft_poll in ('open','closed'));

create table if not exists public.draft_votes (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  voter uuid not null default auth.uid(),
  voter_team uuid references public.teams(id) on delete set null,
  best_team uuid not null references public.teams(id) on delete cascade,
  worst_team uuid not null references public.teams(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season_id, voter),
  check (best_team <> worst_team)
);
alter table public.draft_votes enable row level security;
drop policy if exists "own draft vote" on public.draft_votes;
create policy "own draft vote" on public.draft_votes for select using (voter = auth.uid() or public.has_perm('draft.manage'));

create or replace function public.cast_draft_vote(p_best uuid, p_worst uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_team uuid := public.my_team_id(); v_state text;
begin
  if auth.uid() is null then raise exception 'Inicia sesion para votar'; end if;
  select draft_poll into v_state from public.league_settings where season_id = v_season;
  if v_state is distinct from 'open' then raise exception 'La encuesta del draft no esta abierta'; end if;
  if v_team is null then raise exception 'Solo los entrenadores de la liga pueden votar'; end if;
  if p_best is null or p_worst is null then raise exception 'Elige el mejor y el peor draft'; end if;
  if p_best = p_worst then raise exception 'El mejor y el peor draft deben ser equipos distintos'; end if;
  if p_best = v_team or p_worst = v_team then raise exception 'No puedes votar por tu propio equipo'; end if;
  if (select count(*) from public.season_teams where season_id = v_season and team_id in (p_best, p_worst)) <> 2 then
    raise exception 'Equipo no valido'; end if;
  insert into public.draft_votes(season_id, voter, voter_team, best_team, worst_team)
  values (v_season, auth.uid(), v_team, p_best, p_worst)
  on conflict (season_id, voter) do update set best_team = excluded.best_team, worst_team = excluded.worst_team, voter_team = excluded.voter_team, updated_at = now();
end $$;

create or replace function public.draft_poll_results(p_season uuid default null)
returns table(team_id uuid, best int, worst int, voters int)
language plpgsql stable security definer set search_path = public as $$
declare v_season uuid := coalesce(p_season, public.active_season_id()); v_state text; v_n int;
begin
  select draft_poll into v_state from public.league_settings where season_id = v_season;
  if v_state is distinct from 'closed' and not public.has_perm('draft.manage') then return; end if;
  select count(*) into v_n from public.draft_votes where season_id = v_season;
  return query
    select st.team_id,
      (select count(*) from public.draft_votes d where d.season_id = v_season and d.best_team = st.team_id)::int,
      (select count(*) from public.draft_votes d where d.season_id = v_season and d.worst_team = st.team_id)::int,
      v_n
    from public.season_teams st where st.season_id = v_season;
end $$;

create or replace function public.draft_poll_count(p_season uuid default null)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.draft_votes where season_id = coalesce(p_season, public.active_season_id());
$$;

create or replace function public.set_draft_poll(p_state text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_perm('draft.manage');
  if p_state is not null and p_state not in ('open','closed') then raise exception 'Estado no valido'; end if;
  update public.league_settings set draft_poll = p_state where season_id = public.active_season_id();
end $$;

revoke all on function public.cast_draft_vote(uuid, uuid) from public, anon;
grant execute on function public.cast_draft_vote(uuid, uuid) to authenticated;
grant execute on function public.draft_poll_results(uuid) to anon, authenticated;
grant execute on function public.draft_poll_count(uuid) to anon, authenticated;
revoke all on function public.set_draft_poll(text) from public, anon;
grant execute on function public.set_draft_poll(text) to authenticated;

update public.league_settings set draft_poll = 'open' where season_id = public.active_season_id();
