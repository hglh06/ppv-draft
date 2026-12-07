-- lock_predictions: solo semanas ya reveladas
do $$ declare d text; begin
  d := pg_get_functiondef('public.lock_predictions(int,jsonb)'::regprocedure);
  if position('todavia no se revela' in d) = 0 then
    d := replace(d, $x$  v_dl := public.pred_deadline(v_season, p_week);$x$,
      $x$  if not public.week_revealed(v_season, p_week) then raise exception 'La semana % todavia no se revela', p_week; end if;
  v_dl := public.pred_deadline(v_season, p_week);$x$);
    execute d;
  end if;
end $$;
