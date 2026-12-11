-- Team sheets privados: solo el dueño los ve hasta que los dos equipos subieron y los dos presionaron "Revelar".
-- Ya revelados, los ven los dos trainers de la serie (y el staff para revisar resultados).

create or replace function public.sheet_participant(p_match uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.matches m where m.id = p_match and public.my_team_id() in (m.team_a, m.team_b));
$$;

alter policy "read team_sheets" on public.team_sheets using (
  team_id = public.my_team_id()
  or (public.sheets_open(match_id) and (public.sheet_participant(match_id) or public.has_perm('results.approve')))
);

-- la politica "ALL" del staff ya no deja leer team sheets sin revelar (el staff escribe por save_team_sheet)
alter policy "staff write team_sheets" on public.team_sheets
  using (public.has_perm('results.approve') and public.sheets_open(match_id)) with check (public.has_perm('results.approve'));

create or replace function public.sheet_image_visible(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select (split_part(p_name, '/', 2) = public.my_team_id()::text)
      or exists (select 1 from public.team_sheets ts where ts.image_path = p_name and public.sheets_open(ts.match_id)
                 and (public.sheet_participant(ts.match_id) or public.has_perm('results.approve')));
$$;

-- "Revelar": solo cuando los dos ya subieron su equipo
create or replace function public.set_sheet_ready(p_match uuid, p_ready boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_team uuid := public.my_team_id(); v_m record; v_rival uuid;
begin
  select * into v_m from public.matches where id = p_match;
  if not found then raise exception 'Serie no encontrada'; end if;
  if v_team is null or v_team not in (v_m.team_a, v_m.team_b) or not public.has_perm('team.play') then raise exception 'Solo los trainers de esta serie'; end if;
  if public.sheets_open(p_match) then return true; end if;
  v_rival := case when v_team = v_m.team_a then v_m.team_b else v_m.team_a end;
  if not exists (select 1 from public.team_sheets where match_id = p_match and team_id = v_team and (paste is not null or image_path is not null)) then
    raise exception 'Primero sube tu team sheet';
  end if;
  if p_ready and not exists (select 1 from public.team_sheets where match_id = p_match and team_id = v_rival and (paste is not null or image_path is not null)) then
    raise exception 'Tu rival todavia no sube su team sheet: podras revelar cuando lo suba';
  end if;
  update public.team_sheets set ready = p_ready, ready_at = case when p_ready then now() end where match_id = p_match and team_id = v_team;
  return public.sheets_open(p_match);
end $$;

grant execute on function public.sheet_participant(uuid) to authenticated;

-- Ventana para subir team sheet: de miercoles 00:00 a domingo 23:00 (hora del centro de Mexico) de cada jornada
alter table public.league_settings add column if not exists sheet_opens interval not null default '2 days';
update public.league_settings set sheet_opens = '2 days', sheet_deadline = '6 days 23:00', sheet_deadline_info = '6 days 23:00'
where season_id = public.active_season_id();

create or replace function public.sheet_opens_at(p_match uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select public.week_monday(m.season_id, m.week) + s.sheet_opens
  from public.matches m join public.league_settings s on s.season_id = m.season_id
  where m.id = p_match and m.week is not null limit 1;
$$;
grant execute on function public.sheet_opens_at(uuid) to anon, authenticated;

do $$ declare d text; begin
  d := pg_get_functiondef('public.save_team_sheet(uuid,text,text,uuid)'::regprocedure);
  if position('sheet_opens_at' in d) = 0 then
    d := replace(d, '  v_dl := public.sheet_deadline(p_match, v_team);
', '  if not v_staff and public.sheet_opens_at(p_match) is not null and now() < public.sheet_opens_at(p_match) then
    raise exception ''El team sheet de esta jornada se puede subir desde el %'', to_char(public.sheet_opens_at(p_match) at time zone ''America/Mexico_City'', ''DD/MM HH24:MI'');
  end if;
  v_dl := public.sheet_deadline(p_match, v_team);
');
    if position('sheet_opens_at' in d) = 0 then raise exception 'save_team_sheet: ancla no encontrada'; end if;
    execute d;
  end if;
end $$;
