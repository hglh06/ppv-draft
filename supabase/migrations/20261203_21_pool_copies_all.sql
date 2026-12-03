-- Poner copias y sobrecosto a todo el pool de una temporada de un jalon (opcional: Megas sin copia).
create or replace function public.set_pool_copies(p_season uuid, p_copies int, p_surcharge int, p_skip_megas boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.require_perm('pool.manage');
  update public.season_pokemon sp set
    max_copies = case when p_skip_megas and p.name like 'Mega %' then 1 else greatest(1, p_copies) end,
    copy_surcharge = case when p_skip_megas and p.name like 'Mega %' then 0 else greatest(0, p_surcharge) end
  from public.pokedex p where p.id = sp.pokemon_id and sp.season_id = p_season;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function public.set_pool_copies(uuid,int,int,boolean) to authenticated;
