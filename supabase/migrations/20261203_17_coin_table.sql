-- Monedas de cada equipo (publicas: se ven en la pagina de cada equipo)
create or replace function public.coin_table(p_season uuid)
returns table(team_id uuid, coins int)
language sql stable security definer set search_path = public as $$
  select st.team_id, coalesce((select sum(l.delta) from public.card_ledger l where l.season_id = p_season and l.team_id = st.team_id), 0)::int
  from public.season_teams st where st.season_id = p_season;
$$;
grant execute on function public.coin_table(uuid) to anon, authenticated;
