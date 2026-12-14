-- DQ de series por el admin y team sheets visibles para todos cuando la serie ya se aprobo.

alter table public.matches add column if not exists dq text check (dq in ('teamA','teamB','both'));

-- p_who: 'teamA' / 'teamB' = ese equipo no se presento (el otro gana 2-0 por DQ); 'both' = DQ general (los dos pierden, nadie suma)
create or replace function public.admin_dq(p_match uuid, p_who text)
returns void language plpgsql security definer set search_path = public as $$
declare v_m record; v_win text; v_need int; v_games jsonb := '[]'::jsonb;
begin
  perform public.require_perm('results.approve');
  if p_who not in ('teamA','teamB','both') then raise exception 'DQ invalido'; end if;
  select * into v_m from public.matches where id = p_match for update;
  if not found then raise exception 'Serie no encontrada'; end if;
  if v_m.team_a is null or v_m.team_b is null then raise exception 'La serie no tiene los dos equipos'; end if;
  if v_m.status = 'completed' then raise exception 'Esta serie ya tiene resultado: quita el resultado antes de dar DQ'; end if;
  if p_who <> 'both' then
    v_win := case when p_who = 'teamA' then 'teamB' else 'teamA' end;
    v_need := ceil(coalesce((public.settings_for(v_m.season_id)).best_of, 3) / 2.0)::int;
    select jsonb_agg(jsonb_build_object('game', g, 'winner', v_win, 'replay', null, 'dq', true) order by g) into v_games from generate_series(1, v_need) g;
  end if;
  delete from public.pokemon_stats where match_id = p_match;
  update public.reports set status = 'rejected', reviewed_at = now() where match_id = p_match and status = 'pending';
  update public.matches set status = 'completed', dq = p_who, winner = v_win, games = v_games, replays = '[]'::jsonb where id = p_match;
end $$;
revoke all on function public.admin_dq(uuid, text) from public, anon;
grant execute on function public.admin_dq(uuid, text) to authenticated;

-- quitar un DQ (la serie vuelve a quedar por jugar)
create or replace function public.admin_undo_dq(p_match uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_perm('results.approve');
  if not exists (select 1 from public.matches where id = p_match and dq is not null) then raise exception 'Esta serie no tiene DQ'; end if;
  delete from public.card_ledger where match_id = p_match and reason in ('loss_series','loss_game');
  update public.matches set status = 'pending', dq = null, winner = null, games = '[]'::jsonb, replays = '[]'::jsonb where id = p_match;
end $$;
revoke all on function public.admin_undo_dq(uuid) from public, anon;
grant execute on function public.admin_undo_dq(uuid) to authenticated;

-- el que no se presento no cobra monedas por perder
do $$ declare d text; begin
  d := pg_get_functiondef('public.award_loss_coins(uuid)'::regprocedure);
  if position('v_m.dq' in d) = 0 then
    d := replace(d, '  if not found or v_m.status <> ''completed'' or v_m.winner not in (''teamA'',''teamB'') then return; end if;',
                    '  if not found or v_m.status <> ''completed'' or v_m.winner not in (''teamA'',''teamB'') or v_m.dq is not null then return; end if;');
    if position('v_m.dq' in d) = 0 then raise exception 'award_loss_coins: ancla no encontrada'; end if;
    execute d;
  end if;
end $$;

-- tabla: DQ general = derrota para los dos
do $$ declare d text; begin
  d := pg_get_functiondef('public.season_standings(uuid)'::regprocedure);
  if position('mt.dq' in d) = 0 then
    d := replace(d, 'select mt.team_a, mt.team_b, mt.winner,', 'select mt.team_a, mt.team_b, mt.winner, mt.dq,');
    d := replace(d, 'select m.team_a tid, (case when m.winner is not null then m.winner = ''teamA'' else m.ga > m.gb end) won',
                    'select m.team_a tid, (case when m.dq = ''both'' then false when m.winner is not null then m.winner = ''teamA'' else m.ga > m.gb end) won');
    d := replace(d, 'select m.team_b, (case when m.winner is not null then m.winner = ''teamB'' else m.gb > m.ga end)',
                    'select m.team_b, (case when m.dq = ''both'' then false when m.winner is not null then m.winner = ''teamB'' else m.gb > m.ga end)');
    if position('mt.dq' in d) = 0 or position('m.dq = ''both''' in d) = 0 then raise exception 'season_standings: ancla no encontrada'; end if;
    execute d;
  end if;
end $$;

-- team sheets: cuando la serie ya se aprobo, los ve todo mundo
create or replace function public.sheet_public(p_match uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.matches m where m.id = p_match and m.status = 'completed');
$$;
grant execute on function public.sheet_public(uuid) to anon, authenticated;

alter policy "read team_sheets" on public.team_sheets using (
  team_id = public.my_team_id()
  or public.sheet_public(match_id)
  or (public.sheets_open(match_id) and (public.sheet_participant(match_id) or public.has_perm('results.approve')))
);

create or replace function public.sheet_image_visible(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select (split_part(p_name, '/', 2) = public.my_team_id()::text)
      or exists (select 1 from public.team_sheets ts where ts.image_path = p_name
                 and (public.sheet_public(ts.match_id)
                      or (public.sheets_open(ts.match_id) and (public.sheet_participant(ts.match_id) or public.has_perm('results.approve')))));
$$;
