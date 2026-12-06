-- Periodo de gracia: los cambios con FA pedidos hasta esta fecha no cuentan para el maximo de la temporada.
-- (S5: el fin de semana del draft, hasta el domingo 6 de diciembre a las 11:59 PM, hora CDMX.)
alter table public.league_settings add column if not exists fa_grace_until timestamptz;
update public.league_settings set fa_grace_until = '2026-12-06 23:59:59-06' where season_id = public.active_season_id();

do $mig$
declare d text;
begin
  -- solicitar: dentro del periodo de gracia no se revisa el tope de movimientos
  select pg_get_functiondef('public.request_free_agent'::regproc) into d;
  if position('fa_grace_until' in d) = 0 then
    if position('if coalesce(v_used,0) >= v_set.max_fa and jsonb_array_length' in d) = 0 then raise exception 'request_free_agent cambio'; end if;
    d := replace(d, 'if coalesce(v_used,0) >= v_set.max_fa and jsonb_array_length', 'if coalesce(v_used,0) >= v_set.max_fa and not (v_set.fa_grace_until is not null and now() <= v_set.fa_grace_until) and jsonb_array_length');
    execute d;
  end if;

  -- aprobar: lo que se pidio dentro del periodo de gracia no suma al contador
  select pg_get_functiondef('public.approve_transaction'::regproc) into d;
  if position('fa_grace_until' in d) = 0 then
    if position('> 0 and coalesce(v_used,0) >= v_set.max_fa then' in d) = 0
       or position('update public.waiver_order set fa_used = coalesce(fa_used,0) + 1 where season_id = v_season and team_id = v_tx.team_a;' in d) = 0 then raise exception 'approve_transaction cambio'; end if;
    d := replace(d, '> 0 and coalesce(v_used,0) >= v_set.max_fa then', '> 0 and coalesce(v_used,0) >= v_set.max_fa and not (v_set.fa_grace_until is not null and v_tx.created_at <= v_set.fa_grace_until) then');
    d := replace(d, 'update public.waiver_order set fa_used = coalesce(fa_used,0) + 1 where season_id = v_season and team_id = v_tx.team_a;',
      'update public.waiver_order set fa_used = coalesce(fa_used,0) + case when v_set.fa_grace_until is not null and v_tx.created_at <= v_set.fa_grace_until then 0 else 1 end where season_id = v_season and team_id = v_tx.team_a;');
    execute d;
  end if;
end $mig$;
