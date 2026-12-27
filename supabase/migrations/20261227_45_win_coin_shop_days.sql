-- Monedas por ganar una serie (2-0 o 2-1) y dias de venta de sobres.
alter table public.league_settings
  add column if not exists coins_per_series_win integer not null default 0,
  add column if not exists card_shop_days integer[];   -- dias ISO (1 = lunes ... 7 = domingo) en hora CDMX; null = todos

update public.league_settings set coins_per_series_win = 1, card_shop_days = '{2,3,4}'
 where season_id = public.active_season_id();

-- "martes, miercoles y jueves"
create or replace function public.shop_days_label(p_days integer[])
returns text language sql immutable as $$
  with d as (select distinct x from unnest(p_days) x where x between 1 and 7),
       n as (select array_agg((array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'])[x] order by x) a from d)
  select case when cardinality(a) = 1 then a[1]
              else array_to_string(a[1:cardinality(a) - 1], ', ') || ' y ' || a[cardinality(a)] end
  from n
$$;

create or replace function public.card_shop_open(p_set public.league_settings)
returns boolean language sql stable as $$
  select p_set.card_shop_days is null or cardinality(p_set.card_shop_days) = 0
      or extract(isodow from (now() at time zone 'America/Mexico_City'))::int = any(p_set.card_shop_days)
$$;

-- el ganador de la serie cobra coins_per_series_win (solo series que se cierran de aqui en adelante: lo dispara el trigger al completar)
do $$
declare v_def text; v_anchor text := '  if v_set.coins_per_game_loss <> 0 then';
begin
  v_def := pg_get_functiondef('public.award_loss_coins(uuid)'::regprocedure);
  if position(v_anchor in v_def) = 0 then raise exception 'anchor award_loss_coins no encontrado'; end if;
  if position('win_series' in v_def) = 0 then
    v_def := replace(v_def, v_anchor,
'  if coalesce(v_set.coins_per_series_win, 0) <> 0 then
    insert into public.card_ledger(season_id, team_id, delta, reason, match_id, note)
    values (v_m.season_id, case when v_m.winner = ''teamA'' then v_m.team_a else v_m.team_b end, v_set.coins_per_series_win, ''win_series'', v_m.id,
            format(''Serie ganada %s-%s · jornada %s'', greatest(v_ga, v_gb), least(v_ga, v_gb), coalesce(v_m.week::text, v_m.round, '''')))
    on conflict do nothing;
  end if;
' || v_anchor);
    execute v_def;
  end if;
end $$;

-- los sobres solo se venden los dias configurados
do $$
declare v_def text; v_anchor text := '  if p_tier not in (1, 2, 3) then raise exception ''Tier invalido''; end if;';
begin
  v_def := pg_get_functiondef('public.buy_card(text,integer)'::regprocedure);
  if position(v_anchor in v_def) = 0 then raise exception 'anchor buy_card no encontrado'; end if;
  if position('card_shop_open' in v_def) = 0 then
    v_def := replace(v_def, v_anchor,
'  if not public.card_shop_open(v_set) then
    raise exception ''Los sobres solo se venden los % (hora CDMX)'', public.shop_days_label(v_set.card_shop_days);
  end if;
' || v_anchor);
    execute v_def;
  end if;
end $$;
