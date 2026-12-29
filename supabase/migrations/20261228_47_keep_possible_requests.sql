-- Al aprobar un movimiento solo se rechazan solas las solicitudes que ya no se pueden hacer
-- (revisando el roster de cada equipo, no solo el nombre del Pokemon). Las demas siguen pendientes.

-- motivo por el que una solicitud pendiente ya no se puede hacer (null = sigue siendo posible)
create or replace function public.tx_block_reason(p_tx uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare t record; v_season uuid; n text; v_mon uuid;
begin
  select * into t from public.transactions where id = p_tx;
  if not found then return null; end if;
  v_season := coalesce(t.season_id, public.active_season_id());
  for n in select jsonb_array_elements_text(coalesce(t.give, '[]'::jsonb)) loop
    if not exists (select 1 from public.rosters ro join public.pokedex p on p.id = ro.pokemon_id
                   where ro.season_id = v_season and ro.team_id = t.team_a and p.name = n) then
      return format('%s ya no esta en el roster del equipo', n);
    end if;
  end loop;
  if t.type = 'trade' then
    for n in select jsonb_array_elements_text(coalesce(t.receive, '[]'::jsonb)) loop
      if not exists (select 1 from public.rosters ro join public.pokedex p on p.id = ro.pokemon_id
                     where ro.season_id = v_season and ro.team_id = t.team_b and p.name = n) then
        return format('%s ya no esta en el roster del otro equipo', n);
      end if;
    end loop;
  else
    for n in select jsonb_array_elements_text(coalesce(t.receive, '[]'::jsonb)) loop
      select id into v_mon from public.pokedex where name = n;
      if exists (select 1 from public.rosters where season_id = v_season and team_id = t.team_a and pokemon_id = v_mon) then
        return format('el equipo ya tiene a %s', n);
      end if;
      if public.copies_taken(v_season, v_mon, false) >= public.copies_allowed(v_season, v_mon) then
        return format('%s ya fue asignado por waivers', n);
      end if;
    end loop;
  end if;
  return null;
end $$;

do $$
declare v_def text; v_new text; a int; b int;
  v_fa_start text := '    for o in select t.id, t.team_a, t.receive, t.give from public.transactions t';
  v_fa_end text := E'    end loop;\n\n  elsif v_tx.type = ''trade'' then';
  v_tr_start text := '    for o in select t.id from public.transactions t';
  v_tr_end text := E'    end loop;\n  end if;\n  return jsonb_build_object';
  v_block text := E'    for o in select t.id, public.tx_block_reason(t.id) as why from public.transactions t\n'
    || E'             where t.season_id = v_season and t.id <> v_tx.id and t.type in (''trade'',''free_agent'') and t.status in (''pending_player'',''pending_admin'') loop\n'
    || E'      if o.why is not null then\n'
    || E'        update public.transactions set status = ''rejected'', note = ''Rechazada automaticamente: '' || o.why where id = o.id;\n'
    || E'        v_auto := v_auto || to_jsonb(o.id);\n'
    || E'      end if;\n';
begin
  v_def := pg_get_functiondef('public.approve_transaction(uuid)'::regprocedure);
  if position('tx_block_reason' in v_def) > 0 then return; end if;
  -- bloque de free agency
  a := position(v_fa_start in v_def); b := position(v_fa_end in v_def);
  if a = 0 or b = 0 or b < a then raise exception 'anchor FA no encontrado'; end if;
  v_def := substr(v_def, 1, a - 1) || v_block || substr(v_def, b);
  -- bloque de trades
  a := position(v_tr_start in v_def); b := position(v_tr_end in v_def);
  if a = 0 or b = 0 or b < a then raise exception 'anchor trade no encontrado'; end if;
  v_def := substr(v_def, 1, a - 1) || v_block || substr(v_def, b);
  execute v_def;
end $$;
