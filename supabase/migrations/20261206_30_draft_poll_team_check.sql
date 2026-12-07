-- cast_draft_vote: el equipo del votante debe estar inscrito en la temporada activa
do $$ declare d text; begin
  d := pg_get_functiondef('public.cast_draft_vote(uuid,uuid)'::regprocedure);
  if position('no juega esta temporada' in d) = 0 then
    d := replace(d, $x$if v_team is null then raise exception 'Solo los entrenadores de la liga pueden votar'; end if;$x$,
      $x$if v_team is null or not exists (select 1 from public.season_teams where season_id = v_season and team_id = v_team) then raise exception 'Solo los entrenadores de la liga pueden votar (tu equipo no juega esta temporada)'; end if;$x$);
    execute d;
  end if;
end $$;
