-- Una serie con DQ cuenta como acierto para todos los que la pronosticaron (tablas y monedas)
do $$ declare f text; d text; begin
  foreach f in array array['public.prediction_table(uuid)', 'public.prediction_table_weeks(uuid)', 'public.award_pred_coins(uuid,integer,boolean)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('m.dq is not null or' in d) = 0 then
      d := replace(d, 'count(*) filter (where (p.pick = ''a''', 'count(*) filter (where m.dq is not null or (p.pick = ''a''');
      if position('m.dq is not null or' in d) = 0 then raise exception '%: ancla no encontrada', f; end if;
      execute d;
    end if;
  end loop;
end $$;
