-- Avatar personalizable de cada trainer (pose, peinado, cara, ropa, zapatos y accesorio)
alter table public.teams add column if not exists avatar jsonb;

create or replace function public.save_avatar(p_team uuid, p_avatar jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm('season.manage') and (p_team is distinct from public.my_team_id() or not public.has_perm('team.play')) then
    raise exception 'Solo puedes cambiar el avatar de tu equipo';
  end if;
  if p_avatar is not null and (jsonb_typeof(p_avatar) <> 'object' or length(p_avatar::text) > 2000) then raise exception 'Avatar invalido'; end if;
  update public.teams set avatar = p_avatar where id = p_team;
end $$;
revoke all on function public.save_avatar(uuid, jsonb) from public, anon;
grant execute on function public.save_avatar(uuid, jsonb) to authenticated;
