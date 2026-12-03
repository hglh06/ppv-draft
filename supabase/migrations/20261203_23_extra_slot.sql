-- Espacio extra: al inicio se draftean menos Pokemon que el tope del roster (p. ej. 9 de 10).
-- El espacio que falta se compra en el Emporio. Ese espacio sirve para fichar agentes libres o recibir trades.
alter table public.league_settings
  add column if not exists draft_slots int,          -- null = igual que roster_size
  add column if not exists extra_slot_price int;     -- null = no se vende

alter table public.team_items drop constraint if exists team_items_item_check;
alter table public.team_items add constraint team_items_item_check check (item in ('revive','slot'));

-- espacios que se draftean
create or replace function public.draft_slots_of(p_set public.league_settings) returns int
language sql immutable as $$ select least(coalesce(p_set.draft_slots, p_set.roster_size), p_set.roster_size) $$;

-- tope de roster de un equipo: lo drafteado + espacios comprados (sin pasar roster_size)
create or replace function public.roster_cap(p_season uuid, p_team uuid) returns int
language sql stable security definer set search_path = public as $$
  select least(s.roster_size, public.draft_slots_of(s) + (select count(*)::int from public.team_items i
           where i.season_id = p_season and i.team_id = p_team and i.item = 'slot' and i.status <> 'discarded'))
  from public.league_settings s where s.season_id = p_season limit 1
$$;

create or replace function public.buy_slot() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_team uuid := public.my_team_id(); v_set public.league_settings; v_id uuid;
begin
  if v_team is null or not public.has_perm('team.play') then raise exception 'Necesitas un equipo para comprar'; end if;
  perform 1 from public.teams where id = v_team for update;
  v_set := public.settings_for(v_season);
  if v_set is null or not v_set.cards_enabled then raise exception 'El Emporio esta cerrado en esta temporada'; end if;
  if v_set.extra_slot_price is null then raise exception 'El espacio extra no esta a la venta'; end if;
  if public.roster_cap(v_season, v_team) >= v_set.roster_size then raise exception 'Ya tienes todos los espacios del roster'; end if;
  if public.card_balance(v_season, v_team) < v_set.extra_slot_price then raise exception 'No te alcanza: cuesta % monedas', v_set.extra_slot_price; end if;
  insert into public.team_items(season_id, team_id, item, status, price, used_at) values (v_season, v_team, 'slot', 'used', v_set.extra_slot_price, now()) returning id into v_id;
  insert into public.card_ledger(season_id, team_id, delta, reason, note) values (v_season, v_team, -v_set.extra_slot_price, 'purchase', 'Espacio extra');
  return jsonb_build_object('item_id', v_id, 'cap', public.roster_cap(v_season, v_team), 'balance', public.card_balance(v_season, v_team));
end $$;
grant execute on function public.buy_slot() to authenticated;
grant execute on function public.roster_cap(uuid, uuid) to anon, authenticated;

-- Reescribe las funciones existentes: el draft usa draft_slots y la agencia libre / trades usan roster_cap.
do $mig$
declare d text; n text;
  procedure_fix constant text[] := array['draft_advance','make_draft_pick','force_auto_pick','simulate_draft'];
begin
  foreach n in array procedure_fix loop
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = n;
    if d is null then raise exception 'No existe %', n; end if;
    if position('v_set.roster_size' in d) = 0 then raise exception '% no usa v_set.roster_size', n; end if;
    execute replace(d, 'v_set.roster_size', 'public.draft_slots_of(v_set)');
  end loop;

  select pg_get_functiondef('public.request_free_agent'::regproc) into d;
  if position('v_set.roster_size' in d) = 0 then raise exception 'request_free_agent sin roster_size'; end if;
  execute replace(d, 'v_set.roster_size', 'public.roster_cap(v_season, p_team_id)');

  select pg_get_functiondef('public.approve_transaction'::regproc) into d;
  if position('v_set.roster_size' in d) = 0 or position('create temp table _mv' in d) = 0 then raise exception 'approve_transaction cambio'; end if;
  d := replace(d, 'v_set.roster_size', 'public.roster_cap(v_season, v_tx.team_a)');
  d := replace(d, 'create temp table _mv', $t$if (select count(*) from public.rosters where team_id = v_tx.team_a and season_id = v_season) - jsonb_array_length(coalesce(v_tx.give,'[]'::jsonb)) + jsonb_array_length(coalesce(v_tx.receive,'[]'::jsonb)) > public.roster_cap(v_season, v_tx.team_a)
       or (select count(*) from public.rosters where team_id = v_tx.team_b and season_id = v_season) - jsonb_array_length(coalesce(v_tx.receive,'[]'::jsonb)) + jsonb_array_length(coalesce(v_tx.give,'[]'::jsonb)) > public.roster_cap(v_season, v_tx.team_b) then
      raise exception 'Con este trade un equipo se pasa de sus espacios de roster';
    end if;
    create temp table _mv$t$);
  execute d;
end $mig$;
