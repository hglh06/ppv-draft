-- Precio individual por sobre (tipo + tier). Si un sobre no tiene precio propio, usa el de su tier.
alter table public.league_settings add column if not exists pack_prices jsonb not null default '{}'::jsonb;

create or replace function public.pack_price(p_set public.league_settings, p_category text, p_tier int) returns int
language sql stable set search_path = public as $$
  select coalesce(
    nullif(p_set.pack_prices ->> (p_category || '|' || p_tier), '')::int,
    case p_tier when 1 then p_set.card_price_t1 when 2 then p_set.card_price_t2 when 3 then p_set.card_price_t3 end)
$$;

create or replace function public.buy_card(p_category text, p_tier int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_team uuid := public.my_team_id(); v_set public.league_settings;
        v_price int; v_card text; v_id uuid;
begin
  if v_team is null or not public.has_perm('team.play') then raise exception 'Necesitas un equipo para comprar'; end if;
  perform 1 from public.teams where id = v_team for update;   -- evita compras dobles simultaneas
  v_set := public.settings_for(v_season);
  if v_set is null or not v_set.cards_enabled then raise exception 'El Emporio esta cerrado en esta temporada'; end if;
  if p_tier not in (1, 2, 3) then raise exception 'Tier invalido'; end if;
  v_price := public.pack_price(v_set, p_category, p_tier);
  if v_price is null then raise exception 'Ese sobre no tiene precio'; end if;
  if (select count(*) from public.card_hand where season_id = v_season and team_id = v_team and status = 'held') >= v_set.cards_max_hand then
    raise exception 'Ya tienes % cartas; usa una antes de comprar otra', v_set.cards_max_hand;
  end if;
  if public.card_balance(v_season, v_team) < v_price then raise exception 'No te alcanza: cuesta % monedas', v_price; end if;
  select id into v_card from public.card_defs where active and category = p_category and tier = p_tier order by random() limit 1;
  if v_card is null then raise exception 'No hay cartas de ese tipo y tier'; end if;
  insert into public.card_hand(season_id, team_id, card_id, source, price) values (v_season, v_team, v_card, 'shop', v_price) returning id into v_id;
  insert into public.card_ledger(season_id, team_id, delta, reason, note) values (v_season, v_team, -v_price, 'purchase', 'Compra ' || p_category || ' tier ' || p_tier);
  return jsonb_build_object('hand_id', v_id, 'card_id', v_card, 'balance', public.card_balance(v_season, v_team));
end $$;
