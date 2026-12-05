-- Lista de preselección del draft: cada equipo puede dejar Pokémon en orden.
-- Si se le acaba el tiempo, el autopick toma el primero de su lista que siga disponible y le alcance;
-- si ninguno sirve, hace el autopick normal (el más caro que le alcance).
create table if not exists public.draft_queue (
  season_id uuid not null references public.seasons(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  pokemon_id uuid not null references public.pokedex(id),
  pos int not null,
  primary key (season_id, team_id, pokemon_id)
);
alter table public.draft_queue enable row level security;
drop policy if exists draft_queue_read on public.draft_queue;
create policy draft_queue_read on public.draft_queue for select using (team_id = public.my_team_id() or public.has_perm('draft.manage'));

create or replace function public.set_draft_queue(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_team uuid := public.my_team_id();
begin
  if v_team is null or not public.has_perm('team.play') then raise exception 'Necesitas un equipo para preseleccionar'; end if;
  if coalesce(array_length(p_ids, 1), 0) > 40 then raise exception 'Máximo 40 Pokémon en tu lista'; end if;
  delete from public.draft_queue where season_id = v_season and team_id = v_team;
  insert into public.draft_queue(season_id, team_id, pokemon_id, pos)
    select v_season, v_team, x.id, min(x.ord) from unnest(coalesce(p_ids, '{}'::uuid[])) with ordinality x(id, ord)
    join public.season_pokemon sp on sp.season_id = v_season and sp.pokemon_id = x.id
    group by x.id;
  return (select count(*) from public.draft_queue where season_id = v_season and team_id = v_team);
end $$;
grant execute on function public.set_draft_queue(uuid[]) to authenticated;

-- al elegir un Pokémon se quita de la lista de ese equipo
create or replace function public.trg_draft_queue_clean() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.draft_queue where season_id = new.season_id and team_id = new.team_id and pokemon_id = new.pokemon_id;
  return null;
end $$;
drop trigger if exists draft_queue_clean on public.draft_picks;
create trigger draft_queue_clean after insert on public.draft_picks for each row execute function public.trg_draft_queue_clean();

-- autopick: primero la lista del equipo
do $mig$
declare d text;
begin
  select pg_get_functiondef('public.force_auto_pick(integer)'::regprocedure) into d;
  if position('draft_queue' in d) = 0 then
    if position('  if v_count < public.draft_slots_of(v_set) then' in d) = 0 then raise exception 'force_auto_pick cambio'; end if;
    d := replace(d, '  if v_count < public.draft_slots_of(v_set) then', $t$  if v_count < public.draft_slots_of(v_set) then
    select q.pokemon_id, public.next_copy_cost(v_state.season_id, q.pokemon_id, true) into v_best, v_cost
    from public.draft_queue q join public.season_pokemon sp on sp.season_id = q.season_id and sp.pokemon_id = q.pokemon_id and sp.available
    where q.season_id = v_state.season_id and q.team_id = v_state.current_team_id
      and public.copies_taken(v_state.season_id, q.pokemon_id, true) < public.copies_allowed(v_state.season_id, q.pokemon_id)
      and not exists (select 1 from public.draft_picks dp where dp.season_id = q.season_id and dp.team_id = q.team_id and dp.pokemon_id = q.pokemon_id)
      and (public.copies_taken(v_state.season_id, q.pokemon_id, true) = 0 or public.copy_room(v_state.season_id, v_state.current_team_id, true))
      and public.next_copy_cost(v_state.season_id, q.pokemon_id, true) <= v_set.max_points - v_used
    order by q.pos limit 1;
    if v_best is not null then
      insert into public.draft_picks(season_id, team_id, pokemon_id, round, pick_number, points_paid)
      values (v_state.season_id, v_state.current_team_id, v_best, v_state.current_round, v_state.current_pick, v_cost);
      perform public.draft_advance(v_state.id);
      return;
    end if;
  end if;
  if v_count < public.draft_slots_of(v_set) then$t$);
    execute d;
  end if;
end $mig$;
