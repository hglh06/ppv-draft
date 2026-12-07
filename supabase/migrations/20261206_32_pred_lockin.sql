-- Pronosticos con "lock in": el trainer elige sus picks de la semana y los fija de una vez.
-- Cierran el jueves 00:00 (hora del centro de Mexico) de cada semana del calendario.
create table if not exists public.prediction_locks (
  season_id uuid not null references public.seasons(id) on delete cascade,
  user_id uuid not null default auth.uid(),
  week int not null,
  picks int not null default 0,
  locked_at timestamptz not null default now(),
  primary key (season_id, user_id, week)
);
alter table public.prediction_locks enable row level security;
drop policy if exists "read prediction locks" on public.prediction_locks;
create policy "read prediction locks" on public.prediction_locks for select using (user_id = auth.uid());

-- cierre de pronosticos de una semana: jueves 00:00 CST de esa semana (lunes de revelado + 3 dias)
create or replace function public.pred_deadline(p_season uuid, p_week int)
returns timestamptz language sql stable security definer set search_path = public as $$
  select case when ls.schedule_start is null then null else
    (((ls.schedule_start at time zone 'America/Mexico_City')::date + 3 + 7 * (greatest(coalesce(p_week,1),1) - 1))::timestamp at time zone 'America/Mexico_City') end
  from public.league_settings ls where ls.season_id = p_season;
$$;

create or replace function public.predictions_open(p_match uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.matches m where m.id = p_match and m.status <> 'completed'
    and (m.scheduled_at is null or now() < m.scheduled_at)
    and (public.pred_deadline(m.season_id, m.week) is null or now() < public.pred_deadline(m.season_id, m.week))
    and not exists (select 1 from public.reports r where r.match_id = m.id and r.status in ('pending','approved')));
$$;

-- el guardado suelto ya no se usa: todo pasa por lock in
create or replace function public.save_prediction(p_match uuid, p_pick text)
returns void language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Actualiza la pagina: ahora eliges tus pronosticos y los fijas con Lock in.';
end $$;

create or replace function public.lock_predictions(p_week int, p_picks jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare v_season uuid := public.active_season_id(); v_dl timestamptz; x jsonb; v_m record; v_n int := 0;
begin
  perform public.require_perm('predictions.play');
  if auth.uid() is null then raise exception 'Inicia sesion para hacer pronosticos'; end if;
  if exists (select 1 from public.prediction_locks where season_id = v_season and user_id = auth.uid() and week = p_week) then
    raise exception 'Ya hiciste lock in de la semana %', p_week; end if;
  v_dl := public.pred_deadline(v_season, p_week);
  if v_dl is not null and now() >= v_dl then raise exception 'Los pronosticos de la semana % cerraron el jueves', p_week; end if;
  if jsonb_typeof(p_picks) <> 'array' or jsonb_array_length(p_picks) = 0 then raise exception 'Elige al menos un pronostico antes del lock in'; end if;
  for x in select * from jsonb_array_elements(p_picks) loop
    select id, season_id, week into v_m from public.matches where id = (x->>'match')::uuid;
    if v_m.id is null or v_m.season_id <> v_season or v_m.week <> p_week then raise exception 'Serie no valida para la semana %', p_week; end if;
    if (x->>'pick') not in ('a','b') then raise exception 'Pronostico no valido'; end if;
    if not public.predictions_open(v_m.id) then raise exception 'Una de las series ya cerro sus pronosticos'; end if;
    insert into public.predictions(season_id, match_id, user_id, pick) values (v_season, v_m.id, auth.uid(), x->>'pick')
    on conflict (match_id, user_id) do update set pick = excluded.pick, updated_at = now();
    v_n := v_n + 1;
  end loop;
  insert into public.prediction_locks(season_id, user_id, week, picks) values (v_season, auth.uid(), p_week, v_n);
  return v_n;
end $$;

revoke all on function public.lock_predictions(int, jsonb) from public, anon;
grant execute on function public.lock_predictions(int, jsonb) to authenticated;
grant execute on function public.pred_deadline(uuid, int) to anon, authenticated;
