-- Pronosticos: cada jornada cobran los que mas aciertos tengan (empates cobran todos), sin porcentajes.
alter table public.league_settings add column if not exists pred_top_coins integer not null default 1;

update public.league_settings set pred_top_coins = 1, pred_coins_enabled = true
 where season_id = public.active_season_id();

create or replace function public.award_pred_coins(p_season uuid, p_week integer, p_force boolean default false)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare v_set public.league_settings; v_top int; v_n int := 0;
begin
  if p_week is null then return 0; end if;
  v_set := public.settings_for(p_season);
  if v_set is null or not v_set.cards_enabled or not v_set.pred_coins_enabled then return 0; end if;
  if not p_force and exists (select 1 from public.matches where season_id = p_season and week = p_week
      and coalesce(stage,'regular') = 'regular' and status <> 'completed') then return 0; end if;
  delete from public.card_ledger where season_id = p_season and reason = 'pred_w' || p_week;
  if coalesce(v_set.pred_top_coins, 0) <= 0 then return 0; end if;
  create temp table if not exists _pred_w(team_id uuid, hits int, total int) on commit drop;
  truncate _pred_w;
  insert into _pred_w
    select t.id, count(*) filter (where m.dq is not null or (p.pick = 'a' and public.match_winner(m.winner, m.games) = 'teamA') or (p.pick = 'b' and public.match_winner(m.winner, m.games) = 'teamB'))::int,
           count(*)::int
    from public.predictions p
    join public.matches m on m.id = p.match_id and m.status = 'completed' and m.week = p_week and coalesce(m.stage,'regular') = 'regular'
    join public.teams t on t.user_id = p.user_id
    join public.season_teams st on st.team_id = t.id and st.season_id = p_season
    where p.season_id = p_season and t.id is distinct from m.team_a and t.id is distinct from m.team_b
    group by t.id
    having count(*) >= greatest(coalesce(v_set.pred_min_picks, 1), 1);
  select max(hits) into v_top from _pred_w;
  if coalesce(v_top, 0) <= 0 then return 0; end if;
  insert into public.card_ledger(season_id, team_id, delta, reason, note)
    select p_season, team_id, v_set.pred_top_coins, 'pred_w' || p_week,
           format('Mejor en pronosticos jornada %s: %s/%s aciertos', p_week, hits, total)
    from _pred_w where hits = v_top;
  get diagnostics v_n = row_count;
  return v_n;
end $function$;
