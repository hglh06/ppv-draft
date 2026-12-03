-- Simular draft con dos modos: 'top' = el mas caro que le alcance; 'random' = precio parecido al promedio con azar.
drop function if exists public.simulate_draft();
create or replace function public.simulate_draft(p_mode text default 'random') returns int
language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_state public.draft_state; v_set public.league_settings;
  v_used int; v_count int; v_slots int; v_min int; v_budget int; v_best uuid; v_cost int; v_made int := 0; v_guard int := 0;
begin
  perform public.require_perm('draft.manage');
  if (select status from public.seasons where id = v_season) in ('regular','playoffs','finished') then
    raise exception 'No se puede simular el draft de una temporada ya en juego';
  end if;
  select * into v_state from public.draft_state where season_id = v_season limit 1;
  if not found or (not v_state.is_active and not coalesce(v_state.is_finished,false)) then perform public.start_draft(); end if;
  v_set := public.settings_for(v_season);
  if not exists (select 1 from public.season_pokemon where season_id = v_season and available) then
    raise exception 'No hay Pokemon disponibles en el pool de la temporada';
  end if;
  loop
    select * into v_state from public.draft_state where season_id = v_season for update;
    exit when not v_state.is_active or coalesce(v_state.is_finished,false);
    v_guard := v_guard + 1; exit when v_guard > 2000;
    select count(*), coalesce(sum(coalesce(dp.points_paid, sp.points)),0) into v_count, v_used from public.draft_picks dp
      left join public.season_pokemon sp on sp.pokemon_id = dp.pokemon_id and sp.season_id = dp.season_id
      where dp.season_id = v_season and dp.team_id = v_state.current_team_id;
    v_best := null; v_cost := null;
    if v_count < v_set.roster_size then
      v_slots := v_set.roster_size - v_count;
      -- reserva: lo que costarian los mas baratos que quedan para llenar los demas lugares (con margen)
      select coalesce(sum(pts), 0) into v_min from (select sp.points pts from public.season_pokemon sp
        where sp.season_id = v_season and sp.available and public.copies_taken(v_season, sp.pokemon_id, true) = 0
        order by sp.points limit greatest(v_slots - 1, 0) * 3) c;
      v_min := ceil(v_min / 3.0);
      v_budget := v_set.max_points - v_used - v_min;
      -- apunta a un precio parecido al promedio que le queda por lugar, con algo de azar
      select sp.pokemon_id, sp.points into v_best, v_cost from public.season_pokemon sp
        where sp.season_id = v_season and sp.available and sp.points <= v_budget
          and public.copies_taken(v_season, sp.pokemon_id, true) = 0
        order by case when p_mode = 'top' then -sp.points::numeric
                      else abs(sp.points - ((v_set.max_points - v_used)::numeric / v_slots) * (0.6 + random() * 0.9)) end,
                 random() limit 1;
      if v_best is not null then
        insert into public.draft_picks(season_id, team_id, pokemon_id, round, pick_number, points_paid)
        values (v_season, v_state.current_team_id, v_best, v_state.current_round, v_state.current_pick, v_cost);
        v_made := v_made + 1;
      end if;
    end if;
    perform public.draft_advance(v_state.id);
  end loop;
  return v_made;
end $$;
revoke execute on function public.simulate_draft(text) from public, anon;
grant execute on function public.simulate_draft(text) to authenticated;
