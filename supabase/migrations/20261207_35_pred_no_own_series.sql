-- lock_predictions: no se puede pronosticar la serie de tu propio equipo
do $$ declare d text; begin
  d := pg_get_functiondef('public.lock_predictions(int,jsonb)'::regprocedure);
  if position('tu propia serie' in d) = 0 then
    d := replace(d, $x$    select id, season_id, week into v_m from public.matches where id = (x->>'match')::uuid;$x$,
      $x$    select id, season_id, week, team_a, team_b into v_m from public.matches where id = (x->>'match')::uuid;
    if public.my_team_id() is not null and public.my_team_id() in (v_m.team_a, v_m.team_b) then raise exception 'No puedes pronosticar tu propia serie'; end if;$x$);
    execute d;
  end if;
end $$;
