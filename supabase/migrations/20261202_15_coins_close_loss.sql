-- Monedas por derrota segun el marcador: perder 2-0 da coins_per_series_loss; perder 2-1 da coins_loss_close (null = lo mismo).
alter table public.league_settings add column if not exists coins_loss_close int;

create or replace function public.award_loss_coins(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_m record; v_set public.league_settings; v_loser uuid; v_ga int; v_gb int; v_lw int; v_c int;
begin
  select * into v_m from public.matches where id = p_match;
  if not found or v_m.status <> 'completed' or v_m.winner not in ('teamA','teamB') then return; end if;
  v_set := public.settings_for(v_m.season_id);
  if v_set is null or not v_set.cards_enabled then return; end if;
  if coalesce(v_m.stage,'regular') <> 'regular' and not v_set.coins_in_playoffs then return; end if;
  v_loser := case when v_m.winner = 'teamA' then v_m.team_b else v_m.team_a end;
  select count(*) filter (where g->>'winner' = 'teamA'), count(*) filter (where g->>'winner' = 'teamB')
  into v_ga, v_gb from jsonb_array_elements(coalesce(v_m.games,'[]')) g;
  v_lw := case when v_m.winner = 'teamA' then v_gb else v_ga end;   -- games que gano el perdedor
  v_c := case when v_lw > 0 and v_set.coins_loss_close is not null then v_set.coins_loss_close else v_set.coins_per_series_loss end;
  if v_c <> 0 and v_loser is not null then
    insert into public.card_ledger(season_id, team_id, delta, reason, match_id, note)
    values (v_m.season_id, v_loser, v_c, 'loss_series', v_m.id,
            format('Serie perdida %s-%s · jornada %s', greatest(v_ga, v_gb), least(v_ga, v_gb), coalesce(v_m.week::text, v_m.round, '')))
    on conflict do nothing;
  end if;
  if v_set.coins_per_game_loss <> 0 then
    if v_gb > 0 and v_m.team_a is not null then
      insert into public.card_ledger(season_id, team_id, delta, reason, match_id, note)
      values (v_m.season_id, v_m.team_a, v_set.coins_per_game_loss * v_gb, 'loss_game', v_m.id, v_gb || ' game(s) perdido(s)') on conflict do nothing;
    end if;
    if v_ga > 0 and v_m.team_b is not null then
      insert into public.card_ledger(season_id, team_id, delta, reason, match_id, note)
      values (v_m.season_id, v_m.team_b, v_set.coins_per_game_loss * v_ga, 'loss_game', v_m.id, v_ga || ' game(s) perdido(s)') on conflict do nothing;
    end if;
  end if;
end $$;
revoke execute on function public.award_loss_coins(uuid) from public, anon, authenticated;

update public.league_settings set coins_per_series_loss = 2, coins_loss_close = 1
where season_id = (select id from public.seasons where number = 5);
