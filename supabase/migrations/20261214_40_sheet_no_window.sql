-- Sin restriccion de horario para subir team sheet (ni apertura del miercoles ni cierre del domingo)
alter table public.league_settings alter column sheet_opens drop not null;
alter table public.league_settings alter column sheet_deadline drop not null;
alter table public.league_settings alter column sheet_deadline_info drop not null;
update public.league_settings set sheet_opens = null, sheet_deadline = null, sheet_deadline_info = null where season_id = public.active_season_id();
