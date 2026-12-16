-- Si el admin cambia el precio de un Pokemon, los equipos que ya lo tienen pagan el nuevo precio
-- (se mueve igual que el precio; se conservan descuentos de cartas y el sobrecosto de las copias)
create or replace function public.trg_sp_sync_price()
returns trigger language plpgsql security definer set search_path = public as $$
declare d_pts int := coalesce(new.points,0) - coalesce(old.points,0); d_sur int := coalesce(new.copy_surcharge,0) - coalesce(old.copy_surcharge,0);
begin
  if d_pts = 0 and d_sur = 0 then return new; end if;
  update public.rosters r set points_paid = greatest(0, coalesce(r.points_paid,0) + d_pts
      + case when r.is_copy and coalesce(r.card_id,'') <> 'repetido-extra' then d_sur else 0 end)
  where r.season_id = new.season_id and r.pokemon_id = new.pokemon_id;
  return new;
end $$;
drop trigger if exists sp_sync_price on public.season_pokemon;
create trigger sp_sync_price after update of points, copy_surcharge on public.season_pokemon
  for each row execute function public.trg_sp_sync_price();

-- Spiritomb ya habia bajado de 3 a 2 antes de este cambio
update public.rosters r set points_paid = 2
from public.pokedex p
where p.id = r.pokemon_id and p.name = 'Spiritomb' and r.season_id = public.active_season_id() and not r.is_copy and r.points_paid = 3;
