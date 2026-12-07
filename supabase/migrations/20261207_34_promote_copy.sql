-- Si sale del roster la version normal de un Pokemon y alguien mas tiene la copia shiny,
-- esa copia pasa a ser la normal: deja de ser repetida y paga solo el precio normal (se liberan los puntos del recargo).
create or replace function public.trg_roster_promote_copy()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if coalesce(old.is_copy, false) then return old; end if;
  if exists (select 1 from public.rosters where season_id = old.season_id and pokemon_id = old.pokemon_id and not is_copy) then return old; end if;
  select id into v_id from public.rosters
   where season_id = old.season_id and pokemon_id = old.pokemon_id and is_copy
   order by coalesce(obtained_week, 0), id limit 1;
  if v_id is null then return old; end if;
  update public.rosters r set is_copy = false,
         points_paid = coalesce((select sp.points from public.season_pokemon sp where sp.season_id = r.season_id and sp.pokemon_id = r.pokemon_id), r.points_paid)
   where r.id = v_id;
  return old;
end $$;

drop trigger if exists roster_promote_copy on public.rosters;
create trigger roster_promote_copy after delete on public.rosters
  for each row execute function public.trg_roster_promote_copy();

-- aplicar a los casos que ya pasaron (copias sin version normal en ningun roster)
update public.rosters r set is_copy = false,
       points_paid = coalesce((select sp.points from public.season_pokemon sp where sp.season_id = r.season_id and sp.pokemon_id = r.pokemon_id), r.points_paid)
 where r.is_copy
   and r.season_id = public.active_season_id()
   and not exists (select 1 from public.rosters o where o.season_id = r.season_id and o.pokemon_id = r.pokemon_id and not o.is_copy)
   and r.id = (select r3.id from public.rosters r3 where r3.season_id = r.season_id and r3.pokemon_id = r.pokemon_id and r3.is_copy order by coalesce(r3.obtained_week,0), r3.id limit 1);
