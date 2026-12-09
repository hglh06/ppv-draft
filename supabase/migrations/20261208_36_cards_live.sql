-- Cartas programadas: mercado (rebaja, rebaja doble, fichaje fuera de tiempo, fichaje sin castigo, repetido extra,
-- primero en la fila, presupuesto +5) y caos (sin cambios, CTS para todos, mejor de 1).

alter table public.season_teams add column if not exists points_bonus int not null default 0;
alter table public.transactions add column if not exists card_hand_id uuid references public.card_hand(id) on delete set null;
alter table public.transactions add column if not exists card_id text;
alter table public.card_hand add column if not exists tx_id uuid;
alter table public.rosters add column if not exists discount int not null default 0;
alter table public.rosters add column if not exists card_id text;

-- semana del calendario segun la fecha (lunes 1:00 a.m. de revelado)
create or replace function public.week_now(p_season uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when ls.schedule_start is null then greatest(public.current_week(p_season), 1)
    else greatest(1, floor(extract(epoch from (now() - ls.schedule_start)) / 604800)::int + 1) end
  from public.league_settings ls where ls.season_id = p_season;
$$;

create or replace function public.chaos_active(p_season uuid, p_card text, p_week int default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.card_hand h where h.season_id = p_season and h.card_id = p_card and h.status = 'used'
                 and h.used_week = coalesce(p_week, public.week_now(p_season)));
$$;

create or replace function public.team_max_points(p_season uuid, p_team uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select max_points from public.league_settings where season_id = p_season), 0)
       + coalesce((select points_bonus from public.season_teams where season_id = p_season and team_id = p_team), 0);
$$;

-- precio de un agente libre con carta: rebaja -1, rebaja doble -2, repetido extra = precio normal (sin recargo)
create or replace function public.card_applies(p_season uuid, p_mon uuid, p_card text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_card in ('rebaja','rebaja-doble') then true
              when p_card = 'repetido-extra' then public.copies_taken(p_season, p_mon, false) > 0
              else false end;
$$;
create or replace function public.card_fa_price(p_season uuid, p_mon uuid, p_card text)
returns int language sql stable security definer set search_path = public as $$
  select case p_card
    when 'rebaja' then greatest(0, public.next_copy_cost(p_season, p_mon, false) - 1)
    when 'rebaja-doble' then greatest(0, public.next_copy_cost(p_season, p_mon, false) - 2)
    when 'repetido-extra' then coalesce((select points from public.season_pokemon where season_id = p_season and pokemon_id = p_mon), public.next_copy_cost(p_season, p_mon, false))
    else public.next_copy_cost(p_season, p_mon, false) end;
$$;

-- limite de repetidos por equipo: la carta "repetido extra" lo deja pasar en esa aprobacion
do $$ declare d text; begin
  d := pg_get_functiondef('public.trg_roster_copy()'::regprocedure);
  if position('ppv.copy_extra' in d) = 0 then
    d := replace(d, 'and not public.copy_room(new.season_id, new.team_id, false, new.id) then',
                    'and coalesce(current_setting(''ppv.copy_extra'', true), '''') <> ''on'' and not public.copy_room(new.season_id, new.team_id, false, new.id) then');
    if position('ppv.copy_extra' in d) = 0 then raise exception 'trg_roster_copy: ancla no encontrada'; end if;
    execute d;
  end if;
end $$;

-- solicitud de FA con carta opcional
drop function if exists public.request_free_agent(uuid, jsonb, jsonb);
create or replace function public.request_free_agent(p_team_id uuid, p_give jsonb, p_receive jsonb, p_card uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_set public.league_settings; v_new_total int; v_new_count int; v_used int; v_cost int := 0; n text; v_mon uuid;
  v_h public.card_hand; v_card text; v_first boolean := true; v_tx uuid; v_wk int;
begin
  if not public.has_perm('market.approve') and (p_team_id is distinct from public.my_team_id() or not public.has_perm('team.play')) then raise exception 'No autorizado'; end if;
  v_set := public.settings_for(v_season);
  if v_set is null then raise exception 'La temporada activa no tiene reglas'; end if;
  if public.chaos_active(v_season, 'semana-sin-velocidad') then raise exception 'Esta semana se uso la carta Sin cambios: nadie puede hacer cambios con FA ni trades'; end if;
  v_wk := public.week_now(v_season);
  if p_card is not null then
    select * into v_h from public.card_hand where id = p_card and season_id = v_season and team_id = p_team_id for update;
    if not found or v_h.status <> 'held' then raise exception 'Esa carta ya no esta en tu mano'; end if;
    if v_h.tx_id is not null and exists (select 1 from public.transactions where id = v_h.tx_id and status = 'pending_admin') then raise exception 'Esa carta ya esta en otra solicitud'; end if;
    v_card := v_h.card_id;
    if v_card not in ('rebaja','rebaja-doble','fichaje-tardio','fichaje-sin-castigo','repetido-extra') then raise exception 'Esa carta no se usa al pedir un cambio con FA'; end if;
    if v_card <> 'fichaje-tardio' and jsonb_array_length(coalesce(p_receive,'[]'::jsonb)) = 0 then raise exception 'Esa carta solo sirve si fichas a un Pokemon'; end if;
    if v_card = 'repetido-extra' and not public.would_be_copy(v_season, p_team_id, p_receive) then raise exception 'Repetido extra solo sirve si fichas un Pokemon repetido (shiny)'; end if;
    if exists (select 1 from public.card_hand where season_id = v_season and team_id = p_team_id and status = 'used' and used_week = v_wk)
       or exists (select 1 from public.transactions t where t.season_id = v_season and t.team_a = p_team_id and t.status = 'pending_admin' and t.card_hand_id is not null) then
      raise exception 'Solo puedes usar 1 carta por jornada';
    end if;
  end if;
  for n in select jsonb_array_elements_text(coalesce(p_receive,'[]'::jsonb)) loop
    select sp.pokemon_id into v_mon from public.season_pokemon sp join public.pokedex p on p.id = sp.pokemon_id
    where sp.season_id = v_season and sp.available and p.name = n;
    if v_mon is null then raise exception '% no esta en el pool', n; end if;
    if public.copies_taken(v_season, v_mon, false) >= public.copies_allowed(v_season, v_mon) then raise exception '% no tiene copias libres', n; end if;
    if exists (select 1 from public.rosters where season_id = v_season and team_id = p_team_id and pokemon_id = v_mon) then raise exception 'Ya tienes a %', n; end if;
    if v_first and v_card is not null and public.card_applies(v_season, v_mon, v_card) then
      v_cost := v_cost + public.card_fa_price(v_season, v_mon, v_card); v_first := false;
    else
      v_cost := v_cost + public.next_copy_cost(v_season, v_mon, false);
    end if;
  end loop;
  if exists (select 1 from jsonb_array_elements_text(coalesce(p_give,'[]'::jsonb)) g
     where not exists (select 1 from public.rosters ro join public.pokedex p on p.id = ro.pokemon_id
                       where ro.season_id = v_season and ro.team_id = p_team_id and p.name = g)) then
    raise exception 'Solo puedes soltar Pokemon de tu roster';
  end if;
  if public.would_be_copy(v_season, p_team_id, p_receive) and (public.copy_wait_until(v_season, p_team_id) is not null or public.has_copy_in(v_season, p_team_id, p_give)) then
    raise exception 'Soltaste un repetido: puedes agarrar otro repetido a partir de la semana %', coalesce(public.copy_wait_until(v_season, p_team_id), public.current_week(v_season) + 2);
  end if;
  select coalesce(fa_used,0) into v_used from public.waiver_order where season_id = v_season and team_id = p_team_id;
  if coalesce(v_used,0) >= v_set.max_fa and not (v_set.fa_grace_until is not null and now() <= v_set.fa_grace_until) and jsonb_array_length(coalesce(p_receive,'[]'::jsonb)) > 0 then
    raise exception 'Ya usaste tus % movimientos de FA', v_set.max_fa;
  end if;
  v_new_total := public.team_points(p_team_id, v_season) - public.roster_names_points(p_team_id, p_give, v_season) + v_cost;
  v_new_count := (select count(*) from public.rosters where team_id = p_team_id and season_id = v_season)
    - jsonb_array_length(coalesce(p_give,'[]'::jsonb)) + jsonb_array_length(coalesce(p_receive,'[]'::jsonb));
  if v_new_total > public.team_max_points(v_season, p_team_id) then raise exception 'Excedes el maximo de puntos (%). Nuevo total: %', public.team_max_points(v_season, p_team_id), v_new_total; end if;
  if v_new_count > public.roster_cap(v_season, p_team_id) then raise exception 'Excedes el tamano de roster (%). Nuevo tamano: %', public.roster_cap(v_season, p_team_id), v_new_count; end if;
  insert into public.transactions(type, proposed_by, team_a, give, receive, status, season_id, card_hand_id, card_id)
  values ('free_agent', auth.uid(), p_team_id, coalesce(p_give,'[]'::jsonb), coalesce(p_receive,'[]'::jsonb), 'pending_admin', v_season, p_card, v_card)
  returning id into v_tx;
  if p_card is not null then update public.card_hand set tx_id = v_tx where id = p_card; end if;
end $$;
revoke all on function public.request_free_agent(uuid, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.request_free_agent(uuid, jsonb, jsonb, uuid) to authenticated;

-- aprobacion: precio con carta, tope de puntos por equipo, sin castigo en waivers, repetido extra, semana sin cambios
do $$ declare d text; o text; begin
  d := pg_get_functiondef('public.approve_transaction(uuid)'::regprocedure);
  if position('card_fa_price' in d) = 0 then
    o := d;
    d := replace(d, 'declare v_tx record;', 'declare v_first boolean := true; v_price int; v_tx record;');
    d := replace(d, '  v_week := public.current_week(v_season);
', '  v_week := public.current_week(v_season);
  if public.chaos_active(v_season, ''semana-sin-velocidad'') then raise exception ''Esta semana se uso la carta Sin cambios: no se aprueban cambios ni trades''; end if;
');
    d := replace(d, '      v_cost := v_cost + public.next_copy_cost(v_season, v_mon, false);
    end loop;', '      if v_first and v_tx.card_id is not null and public.card_applies(v_season, v_mon, v_tx.card_id) then
        v_cost := v_cost + public.card_fa_price(v_season, v_mon, v_tx.card_id); v_first := false;
      else
        v_cost := v_cost + public.next_copy_cost(v_season, v_mon, false);
      end if;
    end loop;
    v_first := true;');
    d := replace(d, 'if v_total > v_set.max_points then raise exception ''Con esto el equipo queda en % pts (maximo %)'', v_total, v_set.max_points; end if;',
                    'if v_total > public.team_max_points(v_season, v_tx.team_a) then raise exception ''Con esto el equipo queda en % pts (maximo %)'', v_total, public.team_max_points(v_season, v_tx.team_a); end if;');
    d := replace(d, '      insert into public.rosters(team_id, pokemon_id, season_id, obtained_method, obtained_week, transaction_id, points_paid)
      values (v_tx.team_a, v_mon, v_season, ''free_agent'', v_week, v_tx.id, public.next_copy_cost(v_season, v_mon, false));',
      '      if v_tx.card_id = ''repetido-extra'' then perform set_config(''ppv.copy_extra'', ''on'', true); end if;
      if v_first and v_tx.card_id is not null and public.card_applies(v_season, v_mon, v_tx.card_id) then
        v_price := public.card_fa_price(v_season, v_mon, v_tx.card_id); v_first := false;
        insert into public.rosters(team_id, pokemon_id, season_id, obtained_method, obtained_week, transaction_id, points_paid, discount, card_id)
        values (v_tx.team_a, v_mon, v_season, ''free_agent'', v_week, v_tx.id, v_price, greatest(0, public.next_copy_cost(v_season, v_mon, false) - v_price), v_tx.card_id);
      else
        insert into public.rosters(team_id, pokemon_id, season_id, obtained_method, obtained_week, transaction_id, points_paid)
        values (v_tx.team_a, v_mon, v_season, ''free_agent'', v_week, v_tx.id, public.next_copy_cost(v_season, v_mon, false));
      end if;
      perform set_config(''ppv.copy_extra'', '''', true);');
    d := replace(d, '      select position into v_pos from public.waiver_order where season_id = v_season and team_id = v_tx.team_a;',
                    '      if coalesce(v_tx.card_id, '''') <> ''fichaje-sin-castigo'' then
      select position into v_pos from public.waiver_order where season_id = v_season and team_id = v_tx.team_a;');
    d := replace(d, '      update public.waiver_order set position = v_max where season_id = v_season and team_id = v_tx.team_a;',
                    '      update public.waiver_order set position = v_max where season_id = v_season and team_id = v_tx.team_a;
      end if;');
    d := replace(d, 'if ta > v_set.max_points or tb > v_set.max_points then raise exception ''Con este trade un equipo se pasa de % pts'', v_set.max_points; end if;',
                    'if ta > public.team_max_points(v_season, v_tx.team_a) or tb > public.team_max_points(v_season, v_tx.team_b) then raise exception ''Con este trade un equipo se pasa de su tope de puntos''; end if;');
    if position('card_fa_price' in d) = 0 or position('semana-sin-velocidad' in d) = 0 or position('fichaje-sin-castigo' in d) = 0
       or position('v_set.max_points' in d) > 0 or position('discount, card_id' in d) = 0 or position('v_first := true;' in d) = 0 then
      raise exception 'approve_transaction: alguna ancla no se encontro';
    end if;
    execute d;
  end if;
end $$;

-- trades: tope de puntos por equipo y semana sin cambios
do $$ declare d text; begin
  d := pg_get_functiondef('public.request_trade(uuid,uuid,jsonb,jsonb)'::regprocedure);
  if position('team_max_points' in d) = 0 then
    d := replace(d, '  v_set := public.settings_for(v_season);
', '  v_set := public.settings_for(v_season);
  if public.chaos_active(v_season, ''semana-sin-velocidad'') then raise exception ''Esta semana se uso la carta Sin cambios: nadie puede hacer trades ni cambios con FA''; end if;
');
    d := replace(d, 'if ta > v_set.max_points then', 'if ta > public.team_max_points(v_season, p_team_a) then');
    d := replace(d, 'if tb > v_set.max_points then', 'if tb > public.team_max_points(v_season, p_team_b) then');
    if position('v_set.max_points' in d) > 0 or position('semana-sin-velocidad' in d) = 0 then raise exception 'request_trade: ancla no encontrada'; end if;
    execute d;
  end if;
end $$;

-- la carta reservada en una solicitud: se gasta si se aprueba, regresa a la mano si se rechaza o cancela
create or replace function public.trg_tx_card()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.card_hand_id is null or new.status is not distinct from old.status then return new; end if;
  if new.status = 'approved' then
    update public.card_hand set status = 'used', used_week = public.week_now(new.season_id), used_at = now(), tx_id = new.id where id = new.card_hand_id;
  elsif new.status in ('rejected','cancelled') then
    update public.card_hand set tx_id = null where id = new.card_hand_id and status = 'held';
  end if;
  return new;
end $$;
drop trigger if exists tx_card on public.transactions;
create trigger tx_card after update of status on public.transactions for each row execute function public.trg_tx_card();

-- usar carta desde la mano: las de fichaje se usan en Trades; primero en la fila y presupuesto +5 se aplican al momento
create or replace function public.use_card(p_hand uuid, p_week integer)
returns void language plpgsql security definer set search_path = public as $$
declare v_h public.card_hand; v_pos int;
begin
  select * into v_h from public.card_hand where id = p_hand for update;
  if not found then raise exception 'Carta no encontrada'; end if;
  if not public.has_perm('season.manage') and (v_h.team_id is distinct from public.my_team_id() or not public.has_perm('team.play')) then raise exception 'No autorizado'; end if;
  if v_h.status <> 'held' then raise exception 'Esa carta ya se uso'; end if;
  if v_h.card_id in ('rebaja','rebaja-doble','fichaje-tardio','fichaje-sin-castigo','repetido-extra') then
    raise exception 'Esta carta se usa al pedir un cambio con free agency (en Trades, al elegir el Pokemon)';
  end if;
  if v_h.card_id = 'mezclar' then raise exception 'Mezclar todavia no esta disponible'; end if;
  if p_week is null or p_week < 1 then raise exception 'Jornada invalida'; end if;
  if exists (select 1 from public.card_hand where season_id = v_h.season_id and team_id = v_h.team_id and status = 'used' and used_week = p_week) then
    raise exception 'Ya usaste una carta en la jornada %', p_week;
  end if;
  if exists (select 1 from public.transactions t where t.season_id = v_h.season_id and t.team_a = v_h.team_id and t.status = 'pending_admin' and t.card_hand_id is not null) then
    raise exception 'Ya tienes una carta en una solicitud de FA pendiente (1 carta por jornada)';
  end if;
  update public.card_hand set status = 'used', used_week = p_week, used_at = now() where id = p_hand;
  if v_h.card_id = 'primero-fila' then
    select position into v_pos from public.waiver_order where season_id = v_h.season_id and team_id = v_h.team_id;
    if v_pos is not null and v_pos > 1 then
      update public.waiver_order set position = position + 1 where season_id = v_h.season_id and position < v_pos;
      update public.waiver_order set position = 1 where season_id = v_h.season_id and team_id = v_h.team_id;
    end if;
  elsif v_h.card_id = 'presupuesto-5' then
    update public.season_teams set points_bonus = coalesce(points_bonus, 0) + 5 where season_id = v_h.season_id and team_id = v_h.team_id;
  end if;
end $$;

-- caos: CTS para todos (no se suben team sheets esa jornada)
do $$ declare d text; begin
  d := pg_get_functiondef('public.save_team_sheet(uuid,text,text,uuid)'::regprocedure);
  if position('cts-para-todos' in d) = 0 then
    d := replace(d, '  if not found then raise exception ''Serie no encontrada''; end if;
', '  if not found then raise exception ''Serie no encontrada''; end if;
  if coalesce(v_m.stage, ''regular'') = ''regular'' and public.chaos_active(v_m.season_id, ''cts-para-todos'', v_m.week) then
    raise exception ''Esta jornada se juega con CTS para todos (carta de caos): no se suben team sheets'';
  end if;
');
    if position('cts-para-todos' in d) = 0 then raise exception 'save_team_sheet: ancla no encontrada'; end if;
    execute d;
  end if;
end $$;

-- caos: mejor de 1 (el reporte de esa jornada lleva un solo juego)
do $$ declare d text; begin
  d := pg_get_functiondef('public.submit_report(uuid,jsonb,jsonb,jsonb,text)'::regprocedure);
  if position('semana-singles' in d) = 0 then
    d := replace(d, '  if v_match.status = ''completed'' then raise exception ''Esta serie ya tiene resultado''; end if;
', '  if v_match.status = ''completed'' then raise exception ''Esta serie ya tiene resultado''; end if;
  if coalesce(v_match.stage, ''regular'') = ''regular'' and public.chaos_active(v_match.season_id, ''semana-singles'', v_match.week)
     and (select count(*) from jsonb_array_elements(coalesce(p_games, ''[]''::jsonb)) g where g->>''winner'' in (''teamA'',''teamB'')) <> 1 then
    raise exception ''Esta jornada es al mejor de 1 (carta de caos): reporta un solo juego'';
  end if;
');
    if position('semana-singles' in d) = 0 then raise exception 'submit_report: ancla no encontrada'; end if;
    execute d;
  end if;
end $$;

grant execute on function public.week_now(uuid) to anon, authenticated;
grant execute on function public.chaos_active(uuid, text, int) to anon, authenticated;
grant execute on function public.team_max_points(uuid, uuid) to anon, authenticated;
