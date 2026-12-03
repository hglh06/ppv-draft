-- El autopick ya no elige copias (shiny): solo Pokemon que nadie ha drafteado.
create or replace function public.force_auto_pick()
returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_state public.draft_state; v_set public.league_settings; v_used int; v_count int; v_best uuid; v_cost int;
begin
  select * into v_state from public.draft_state where season_id = public.active_season_id() and is_active and not coalesce(is_finished,false) for update;
  if not found or v_state.is_paused then return; end if;
  v_set := public.settings_for(v_state.season_id);
  if not public.has_perm('draft.manage') and extract(epoch from (now() - v_state.turn_started_at)) < v_set.draft_pick_seconds then return; end if;
  select count(*), coalesce(sum(coalesce(dp.points_paid, sp.points)),0) into v_count, v_used from public.draft_picks dp
  left join public.season_pokemon sp on sp.pokemon_id = dp.pokemon_id and sp.season_id = dp.season_id
  where dp.season_id = v_state.season_id and dp.team_id = v_state.current_team_id;
  if v_count < v_set.roster_size then
    select x.pokemon_id, x.cost into v_best, v_cost from (
      select sp.pokemon_id, p.name, public.next_copy_cost(v_state.season_id, sp.pokemon_id, true) cost
      from public.season_pokemon sp join public.pokedex p on p.id = sp.pokemon_id
      where sp.season_id = v_state.season_id and sp.available
        and public.copies_taken(v_state.season_id, sp.pokemon_id, true) = 0
    ) x where x.cost <= v_set.max_points - v_used
    order by x.cost desc, x.name asc limit 1;
    if v_best is not null then
      insert into public.draft_picks(season_id, team_id, pokemon_id, round, pick_number, points_paid)
      values (v_state.season_id, v_state.current_team_id, v_best, v_state.current_round, v_state.current_pick, v_cost);
    end if;
  end if;
  perform public.draft_advance(v_state.id);
end $function$;
