-- Partido de apertura (jueves/viernes) y de cierre (lunes) de cada semana, los elige el admin.
alter table public.matches add column if not exists feature text check (feature in ('open','close'));

create or replace function public.admin_set_feature(p_match uuid, p_kind text)
returns void language plpgsql security definer set search_path = public as $$
declare v_m record;
begin
  perform public.require_perm('results.approve');
  if p_kind is not null and p_kind not in ('open','close') then raise exception 'Tipo invalido'; end if;
  select * into v_m from public.matches where id = p_match for update;
  if not found then raise exception 'Serie no encontrada'; end if;
  if p_kind is not null then
    -- solo una apertura y un cierre por semana
    update public.matches set feature = null
    where season_id = v_m.season_id and week = v_m.week and coalesce(stage,'regular') = coalesce(v_m.stage,'regular') and feature = p_kind and id <> p_match;
  end if;
  update public.matches set feature = p_kind where id = p_match;
end $$;
revoke all on function public.admin_set_feature(uuid, text) from public, anon;
grant execute on function public.admin_set_feature(uuid, text) to authenticated;

-- ya no se manda correo cuando se aprueba un trade o un cambio con FA: se avisa en Home y en el panel de entrenador
alter table public.transactions disable trigger trigger_send_trade_email;
