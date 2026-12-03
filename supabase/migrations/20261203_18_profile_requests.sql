-- Cambios de perfil del equipo (trainer, Champions ID, titulo, Pokemon favorito) que aprueba el comisionado.
create table if not exists public.profile_requests (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  requested_by uuid default auth.uid(),
  coach_name text, coach_title text, champions_id text, favorite_pokemon text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','canceled')),
  note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz, reviewed_by uuid
);
create unique index if not exists profile_requests_one_pending on public.profile_requests(team_id) where status = 'pending';
alter table public.profile_requests enable row level security;
drop policy if exists "read profile_requests" on public.profile_requests;
create policy "read profile_requests" on public.profile_requests for select using (team_id = public.my_team_id() or public.has_perm('season.manage'));

create or replace function public.request_profile_change(p_coach text, p_title text, p_cid text, p_fav text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_team uuid := public.my_team_id(); v_season uuid := public.active_season_id(); v_id uuid; v_cid text;
begin
  if v_team is null or not public.has_perm('team.play') then raise exception 'Necesitas un equipo para editar el perfil'; end if;
  v_cid := nullif(regexp_replace(coalesce(p_cid,''), '[^0-9A-Za-z]', '', 'g'), '');
  if v_cid is not null and length(v_cid) > 20 then raise exception 'El Champions ID es demasiado largo'; end if;
  if length(coalesce(p_coach,'')) > 40 or length(coalesce(p_title,'')) > 60 or length(coalesce(p_fav,'')) > 40 then raise exception 'Algun campo es demasiado largo'; end if;
  update public.profile_requests set status = 'canceled', reviewed_at = now() where team_id = v_team and status = 'pending';
  insert into public.profile_requests(season_id, team_id, coach_name, coach_title, champions_id, favorite_pokemon)
  values (v_season, v_team, nullif(trim(p_coach),''), nullif(trim(p_title),''), v_cid, nullif(trim(p_fav),''))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.review_profile_change(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.profile_requests;
begin
  perform public.require_perm('season.manage');
  select * into r from public.profile_requests where id = p_id for update;
  if not found or r.status <> 'pending' then raise exception 'Solicitud no encontrada o ya revisada'; end if;
  if p_approve then
    update public.teams set coach_title = r.coach_title, champions_id = r.champions_id, favorite_pokemon = r.favorite_pokemon where id = r.team_id;
    update public.season_teams set coach_name = r.coach_name where team_id = r.team_id and season_id = r.season_id;
    update public.teams set coach_name = r.coach_name where id = r.team_id and r.coach_name is not null;
  end if;
  update public.profile_requests set status = case when p_approve then 'approved' else 'rejected' end, note = p_note, reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
end $$;
