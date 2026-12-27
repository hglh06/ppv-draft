// Carga una temporada desde Supabase y la convierte a las mismas formas de datos
// que usaba el prototipo del rediseno (TEAMS, RAW_MATCHES, PROFILES, POOL, etc.).
import { supabase, fetchAll } from "./supabase.js"
import { POKE_IDS } from "./pokeids.js"

const LOCAL_LOGOS = {
  "inter-di-lorenzo": "inter-di-lorenzo.webp", "canolovers": "canolovers.webp", "chaewons": "chaewons.webp",
  "clangourous-chromes": "clangourous-chromes.webp", "vampotros": "vampotros.webp", "blue-cock": "blue-cock.webp",
  "mamitas-la-paz": "mamitas-la-paz.webp", "los-diggers": "diggers.webp", "canolo-haters": "canolo-haters.webp",
  "los-griyos": "los-griyos.webp", "mega-avinites": "mega-avinites.webp", "los-pats": "los-pats.webp",
  "richampions-vgc": "richampions-vgc.png", "golden-tapus": "golden-tapus.webp", "brandogerpons": "brandogerpons.webp",
  "pokevmon": "pokevmon.webp", "winstoni": "winstoni.webp", "browtlans": "browtlans.webp"
}
// Campeones de temporadas anteriores a la base de datos
// campeones de las temporadas 1 a 3 (por id del equipo: si el trainer cambia el nombre, sigue apareciendo)
const HOF_PAST = [[1, "14e4dc3a-575b-45b0-a543-9c93a2b51eb4", "Season 1 y 3 Champ"], [2, "75d67fe2-cad0-413d-a044-869402832179", "Season 2 Champ"], [3, "14e4dc3a-575b-45b0-a543-9c93a2b51eb4", "Season 1 y 3 Champ"]]

const slug = n => n.toLowerCase().replace(/\s+/g, "-")
const hue = s => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360; return h }
const ytId = u => {
  if (!u) return null
  const m = String(u).match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{6,})/)
  return m ? m[1] : null
}
const lc = s => (s || "").toLowerCase()
const typesOf = p => [lc(p.type1), lc(p.type2)].filter(t => t && t !== "none").join("/") || "normal"

export async function loadSeasons() {
  const { data, error } = await supabase.from("seasons").select("*").order("number", { ascending: false })
  if (error) throw error
  return data || []
}

export function pickSeason(seasons) {
  const q = new URLSearchParams(location.search).get("t")
  const byNum = q && seasons.find(s => String(s.number) === q)
  return byNum || seasons.find(s => s.is_active) || seasons[0]
}

export async function loadSeason(season, session) {
  const sid = season.id
  const [settingsQ, confsQ, stQ, matchesQ, stats, rosters, pool, orderQ, picksQ, txQ, waiversQ, escQ, seasonsAll, nickQ, postsQ, predQ, predTabQ, predWkQ, repPendQ, cardDefsQ, cardTableQ, myLedgerQ, restQ, itemsQ, coinsQ, predLockQ] = await Promise.all([
    supabase.from("league_settings").select("*").eq("season_id", sid).maybeSingle(),
    supabase.from("conferences").select("*").eq("season_id", sid).order("sort"),
    supabase.from("season_teams").select("*, team:team_id(id,name,user_id,coach_title,favorite_pokemon,logo,champions_id)").eq("season_id", sid),
    supabase.from("matches").select("*").eq("season_id", sid).order("week", { ascending: true }),
    fetchAll(() => supabase.from("pokemon_stats").select("match_id,team_id,pokemon_name,game,kills,deaths,stage,week").eq("season_id", sid).order("id")),
    fetchAll(() => supabase.from("rosters").select("id,team_id,obtained_method,obtained_week,created_at,points_paid,discount,card_id,is_starter,is_copy,pokemon:pokemon_id(name,type1,type2,ability1,ability2,hiddenability,sprite)").eq("season_id", sid).order("id")),
    fetchAll(() => supabase.from("season_pokemon").select("points,available,max_copies,copy_surcharge,pokemon:pokemon_id(id,name,type1,type2,sprite)").eq("season_id", sid).order("id")),
    supabase.from("draft_order").select("team_id,draft_position").eq("season_id", sid).order("draft_position"),
    supabase.from("draft_picks").select("team_id,round,pick_number,is_copy,pokemon:pokemon_id(name)").eq("season_id", sid).order("pick_number"),
    supabase.from("transactions").select("*").eq("season_id", sid).order("created_at", { ascending: false }),
    supabase.from("waiver_order").select("*").eq("season_id", sid).order("position"),
    supabase.from("pokemon_escapes").select("*, pokemon:pokemon_id(name)").eq("season_id", sid).order("created_at", { ascending: false }),
    supabase.from("seasons").select("id,number,champion_team_id,status").order("number"),
    supabase.from("pokemon_nicknames").select("team_id,pokemon_name,nickname").eq("season_id", sid),
    supabase.from("posts").select("*").or(`season_id.is.null,season_id.eq.${sid}`).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(12),
    supabase.from("predictions").select("match_id,user_id,pick").eq("season_id", sid),
    supabase.rpc("prediction_table", { p_season: sid }),
    supabase.rpc("prediction_table_weeks", { p_season: sid }),
    supabase.from("reports").select("match_id").eq("season_id", sid).eq("status", "pending"),
    supabase.from("card_defs").select("*").order("sort"),
    supabase.rpc("card_table", { p_season: sid }),
    session?.user ? supabase.from("card_ledger").select("team_id,delta,reason,note,created_at").eq("season_id", sid).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    supabase.rpc("rest_status", { p_season: sid }),
    supabase.from("team_items").select("*").eq("season_id", sid),
    supabase.rpc("coin_table", { p_season: sid }),
    session?.user ? supabase.from("prediction_locks").select("week,picks,locked_at").eq("season_id", sid).eq("user_id", session.user.id) : Promise.resolve({ data: [] })
  ])
  const RULES = Object.assign({ roster_size: 8, max_points: 60, points_win: 3, points_loss: 0, playoff_teams: 8, max_fa: 10, faint_limit: null, trade_max_diff: 3, best_of: 3, allow_duplicates: false, starters_per_team: 0, season_format: "conferences", pots_count: 3, max_copies_per_team: 1, reveal_weekly: false, schedule_start: null, cards_enabled: false, cards_cutoff: null, cards_scope: "conference", cards_block_after_use: true, pred_coins_enabled: false, pred_coin_tiers: [], pred_min_picks: 4, pred_top_coins: 1, rest_enabled: false, rest_after_games: null, rest_after_faints: null, rest_series: 1, rest_in_playoffs: false, sheets_enabled: false, revive_price: null, revive_max_per_team: null, coins_loss_close: null, coins_per_series_win: 0, card_shop_days: null, draft_slots: null, extra_slot_price: null }, settingsQ.data || {})
  const confs = confsQ.data || []
  const FORMAT = RULES.season_format || "conferences", GENERAL = FORMAT !== "conferences"
  // tabla general con 2 conferencias "de adorno" (como NFC/AFC): cada equipo tiene su conferencia y su color,
  // pero la tabla, los playoffs y el calendario son generales. Solo bombos queda con una sola tabla sin conferencias.
  const ONE = GENERAL && !(FORMAT === "table" && confs.length >= 2)
  const KEYS = ONE ? ["rojo"] : ["rojo", "azul"]
  const confKey = {}; confs.slice(0, 2).forEach((c, i) => { confKey[c.id] = KEYS[i] || "azul" })
  const CONF = {
    rojo: { name: ONE ? (FORMAT === "pots" ? "Fase de liga" : "Tabla general") : confs[0]?.name || "Conferencia 1", v: "var(--rojo)", hex: confs[0]?.color || "#FF4B2B"  /* los colores de conferencia se quedan aunque sea tabla general; el acento solo va en detalles (--volt) */, id: ONE ? null : confs[0]?.id },
    azul: { name: confs[1]?.name || "Conferencia 2", v: "var(--verde)", hex: confs[1]?.color || "#7ED13A", id: confs[1]?.id }
  }

  // ---------- equipos y standings ----------
  const teamKey = x => ONE ? "rojo" : confKey[x.conference_id] || (GENERAL ? "rojo" : undefined)
  const st = (stQ.data || []).filter(x => teamKey(x))
  const unassigned = (stQ.data || []).filter(x => !teamKey(x))
  const regular = (matchesQ.data || []).filter(m => (m.stage || "regular") === "regular")
  const done = regular.filter(m => m.status === "completed")
  const tally = {}
  st.forEach(x => { tally[x.team_id] = { w: 0, l: 0, d: 0 } })
  const gamesOf = m => {
    const g = Array.isArray(m.games) ? m.games : []
    return g.map(x => x?.winner === "teamA" ? "a" : x?.winner === "teamB" ? "b" : "").filter(Boolean).join("")
  }
  done.forEach(m => {
    const seq = gamesOf(m), ga = [...seq].filter(x => x === "a").length, gb = seq.length - ga
    const A = tally[m.team_a], B = tally[m.team_b]
    if (!A || !B) return
    if (m.dq === "both") { A.l++; B.l++; return }
    const aWon = m.winner ? m.winner === "teamA" : ga > gb
    if (aWon) { A.w++; B.l++ } else { B.w++; A.l++ }
    A.d += ga - gb; B.d += gb - ga
  })
  const pts = t => t.w * RULES.points_win + t.l * RULES.points_loss
  const TEAMS = []
  KEYS.forEach(k => {
    st.filter(x => teamKey(x) === k).map(x => {
      const name = x.display_name || x.team?.name || "Equipo"
      const s = slug(name), h = hue(name)
      return {
        id: x.team_id, n: name, c: k, ...tally[x.team_id], h: [h, (h + 30) % 360],
        abbr: x.abbr || name.replace(/^(Los|Las|La|El)\s+/i, "").replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase(),
        // el logo vinculado en Supabase manda; la copia local solo se usa si el equipo no tiene logo
        logoLocal: (x.logo || x.team?.logo) ? null : (LOCAL_LOGOS[s] || null), logo: x.logo || x.team?.logo || null,
        coach: x.coach_name || "", title: x.team?.coach_title || "", fav: x.team?.favorite_pokemon || "",
        user_id: x.team?.user_id || null, champions_id: x.team?.champions_id || null,
        maxp: (RULES.max_points || 0) + (x.points_bonus || 0), bonus: x.points_bonus || 0
      }
    }).sort((a, b) => pts(b) - pts(a) || b.d - a.d || a.n.localeCompare(b.n)).forEach(t => TEAMS.push(t))
  })
  const IDX = {}; TEAMS.forEach((t, i) => { IDX[t.id] = i })
  const ABBR = TEAMS.map(t => t.abbr)

  // ---------- partidos ----------
  const RAW_MATCHES = [], MATCH_IDS = [], GAMES = []
  // DQ general: no tiene juegos, se muestra aparte en la semana
  const DQ_BOTH = done.filter(m => m.dq === "both" && IDX[m.team_a] != null && IDX[m.team_b] != null).map(m => ({ id: m.id, w: m.week, a: IDX[m.team_a], b: IDX[m.team_b] }))
  const statsBy = {}
  stats.forEach(s => { (statsBy[s.match_id] = statsBy[s.match_id] || []).push(s) })
  done.filter(m => IDX[m.team_a] != null && IDX[m.team_b] != null).sort((x, y) => x.week - y.week).forEach(m => {
    const seq = gamesOf(m)
    if (!seq) return
    const ids = (Array.isArray(m.replays) ? m.replays : []).map(ytId).filter(Boolean)
    RAW_MATCHES.push([m.week, IDX[m.team_a], IDX[m.team_b], seq, ids, m.dq || null])
    MATCH_IDS.push(m.id)
    const rows = statsBy[m.id] || []
    GAMES.push([...seq].map((_, gi) => [
      rows.filter(r => r.game === gi + 1 && r.team_id === m.team_a).map(r => r.pokemon_name),
      rows.filter(r => r.game === gi + 1 && r.team_id === m.team_b).map(r => r.pokemon_name)
    ]))
  })
  const PENDING = regular.filter(m => m.status !== "completed" && IDX[m.team_a] != null && IDX[m.team_b] != null)
    .map(m => ({ id: m.id, w: m.week, a: IDX[m.team_a], b: IDX[m.team_b], c: TEAMS[IDX[m.team_a]].c, at: m.scheduled_at, reported: (repPendQ.data || []).some(r => r.match_id === m.id) }))
  const WEEKS = Math.max(0, ...regular.map(m => m.week || 0))

  // ---------- pool y sprites ----------
  const SPRITE = {}, POINTS = {}, TYPES = {}, COPIES = {}, MON_ID = {}
  const POOL = []
  pool.forEach(p => {
    const n = p.pokemon?.name; if (!n) return
    SPRITE[n] = p.pokemon.sprite; POINTS[n] = p.points; TYPES[n] = typesOf(p.pokemon); MON_ID[n] = p.pokemon.id
    COPIES[n] = { max: RULES.allow_duplicates ? Math.max(1, p.max_copies || 1) : 1, surcharge: p.copy_surcharge || 0 }
    if (p.available) POOL.push([n, p.points ?? 0, TYPES[n], POKE_IDS[n] || 0])
  })
  POOL.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))

  // ---------- perfiles y rosters ----------
  const byTeamMon = {}
  stats.forEach(s => {
    const k = s.team_id + "|" + s.pokemon_name
    const o = byTeamMon[k] = byTeamMon[k] || { g: 0, k: 0, d: 0 }
    o.g++; o.k += s.kills; o.d += s.deaths
  })
  const OBT = { draft: "Draft", free_agent: "Free agent", trade: "Trade" }
  const waiverBy = {}; (waiversQ.data || []).forEach(w => { waiverBy[w.team_id] = w })
  const PROFILES = TEAMS.map(t => {
    const roster = rosters.filter(r => r.team_id === t.id && r.pokemon).map(r => {
      const p = r.pokemon, n = p.name
      SPRITE[n] = SPRITE[n] || p.sprite
      const ab = [p.ability1, p.ability2, p.hiddenability].filter(a => a && a !== "None").join(" / ")
      const s = byTeamMon[t.id + "|" + n] || { g: 0, k: 0, d: 0 }
      return [n, r.points_paid ?? POINTS[n] ?? 0, typesOf(p), ab, OBT[r.obtained_method] || "Draft", s.g, s.k, s.d, r.id, !!r.is_starter, !!r.is_copy, r.discount || 0, r.card_id || null]
    })
    const used = roster.reduce((s, r) => s + r[1], 0)
    const fa = waiverBy[t.id]?.fa_used ?? (txQ.data || []).filter(x => x.type === "free_agent" && x.status === "approved" && x.team_a === t.id).length
    return [t.coach || "Por definir", t.title || "-", `${used}/${t.maxp}`, fa, t.fav || "-", roster]
  })
  // dueños por Pokemon (con copias repetidas puede haber varios)
  const OWNERS = {}
  rosters.forEach(r => { const n = r.pokemon?.name, i = IDX[r.team_id]; if (n && i != null) (OWNERS[n] = OWNERS[n] || []).push(i) })
  Object.keys(COPIES).forEach(n => { const c = COPIES[n], taken = (OWNERS[n] || []).length; c.taken = taken; c.next = (POINTS[n] ?? 0) + c.surcharge * taken })
  const NICKS = {}
  ;(nickQ.data || []).forEach(x => { const i = IDX[x.team_id]; if (i == null) return; (NICKS[i] = NICKS[i] || {})[x.pokemon_name] = x.nickname })
  const PREDS = predQ.data || [], PRED_TABLE = predTabQ.data || [], PRED_WEEKS = predWkQ.data || []
  const POSTS = postsQ.data || []
  const CHAMPIONS_ID = {}; TEAMS.forEach((t, i) => { if (t.champions_id) CHAMPIONS_ID[i] = t.champions_id })

  // ---------- leaderboard ----------
  // cada Pokemon cuenta por equipo: el normal y su copia shiny en otro equipo son entradas distintas
  const agg = {}
  const isCopy = (tid, n) => rosters.some(r => r.team_id === tid && r.pokemon?.name === n && r.is_copy)
  stats.forEach(s => {
    const key = (s.team_id || "") + "|" + s.pokemon_name
    const o = agg[key] = agg[key] || { n: s.pokemon_name, ti: IDX[s.team_id] ?? null, shiny: isCopy(s.team_id, s.pokemon_name), g: 0, k: 0, d: 0 }
    o.g++; o.k += s.kills; o.d += s.deaths
  })
  const lead = Object.values(agg).sort((a, b) => b.k - a.k || a.d - b.d || a.n.localeCompare(b.n))
  const MONS_FULL = lead.slice(0, 20).map(m => [m.n, m.g, m.k, m.d, m.ti, m.shiny])
  const MONS = lead.slice(0, 8).map(m => [m.n, m.k, +(m.k / (m.d || 1)).toFixed(2), m.ti, m.shiny])
  const KD_BEST = lead.filter(m => m.g >= 2).sort((a, b) => b.k / (b.d || 1) - a.k / (a.d || 1) || b.k - a.k)[0] || null

  // ---------- draft ----------
  const order = (orderQ.data || []).filter(o => IDX[o.team_id] != null)
  const DRAFT_ORDER = order.map(o => IDX[o.team_id])
  const picks = picksQ.data || []
  const rounds = Math.max(Math.min(RULES.draft_slots ?? RULES.roster_size, RULES.roster_size) || 0, ...picks.map(p => p.round || 0))
  const DRAFT_SHINY = {}; picks.forEach(p => { if (p.is_copy && IDX[p.team_id] != null) DRAFT_SHINY[p.round + "|" + IDX[p.team_id]] = true })
  const DRAFT_ROUNDS = Array.from({ length: DRAFT_ORDER.length ? rounds : 0 }, (_, ri) =>
    DRAFT_ORDER.map(ti => picks.find(p => p.round === ri + 1 && IDX[p.team_id] === ti)?.pokemon?.name || null))

  // ---------- playoffs ----------
  const po = (matchesQ.data || []).filter(m => m.stage === "playoff")
  const slot = code => {
    const m = po.find(x => x.round === code)
    if (!m) return { a: null, b: null }
    const o = { a: IDX[m.team_a] ?? null, b: IDX[m.team_b] ?? null, id: m.id }
    const seq = gamesOf(m)
    if (m.status === "completed" && m.winner) o.w = m.winner === "teamA" ? "a" : "b"
    else if (seq) o.seq = seq
    return o
  }
  const PLAYOFFS = {
    A: { wc: slot("A_WC"), qf: slot("A_QF"), sf: slot("A_SF") },
    B: { wc: slot("B_WC"), qf: slot("B_QF"), sf: slot("B_SF") },
    final: slot("FINAL")
  }
  let SEEDS = [...new Set(po.flatMap(m => [IDX[m.team_a], IDX[m.team_b]]).filter(x => x != null))]
  if (!SEEDS.length && TEAMS.length && GENERAL) SEEDS = TEAMS.map((t, i) => [t, i]).sort(([a], [b]) => pts(b) - pts(a) || b.d - a.d || a.n.localeCompare(b.n)).slice(0, RULES.playoff_teams || 8).map(([, i]) => i)
  if (!SEEDS.length && TEAMS.length) SEEDS = KEYS.flatMap(k => TEAMS.map((t, i) => [t, i]).filter(([t]) => t.c === k).slice(0, ONE ? (RULES.playoff_teams || 8) : 4).map(([, i]) => i))

  // ---------- salon de la fama ----------
  const HOF = HOF_PAST.map(([s, id, lab]) => [s, IDX[id] ?? -1, lab])
  ;(seasonsAll.data || []).filter(s => s.number && s.number > 3 && s.number < season.number && s.champion_team_id).forEach(s => {
    HOF.push([s.number, IDX[s.champion_team_id] ?? -1, "Campeon de los playoffs"])
  })

  // ---------- sesion ----------
  let ME = -1, ROLES = {}, role = null, PERMS = []
  if (session?.user) {
    const [{ data: prof }, { data: perms }] = await Promise.all([
      supabase.from("profiles").select("role,display_name").eq("id", session.user.id).maybeSingle(),
      supabase.rpc("my_permissions")
    ])
    role = prof?.role || "player"
    PERMS = perms || []
    ME = TEAMS.findIndex(t => t.user_id === session.user.id)
    const can = p => PERMS.includes("all") || PERMS.includes(p)
    const r = ["trainer"]; if (can("media.access")) r.push("cm"); if (can("all")) r.push("admin")
    ROLES[ME] = r
  }

  const theme = season.theme || {}
  const revealAt = w => RULES.reveal_weekly && RULES.schedule_start ? new Date(new Date(RULES.schedule_start).getTime() + 7 * 864e5 * (Math.max(1, w) - 1)) : null
  const weekHidden = w => { const d = revealAt(w); return !!d && d > new Date() }
  const revealLabel = w => { const d = revealAt(w); return d ? d.toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short", timeZone: "America/Mexico_City" }) : "" }
  const TOTAL_WEEKS = Math.max(WEEKS, RULES.regular_weeks || 0)
  // pronosticos: se fijan con lock in y cierran el jueves 00:00 (hora del centro de Mexico) de cada semana
  const predDeadline = w => { if (!RULES.schedule_start) return null; const c = new Date(new Date(RULES.schedule_start).getTime() - 6 * 36e5); return new Date(Date.UTC(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate() + 3 + 7 * (Math.max(1, w) - 1), 6, 0)) }
  const PRED_LOCKS = Object.fromEntries((predLockQ.data || []).map(l => [l.week, l]))
  const CARD_DEFS = cardDefsQ.data || []
  const CARD_TABLE = cardTableQ.data || []
  // semana del calendario por fecha (igual que week_now en la base): las cartas de caos aplican a su jornada
  const WEEK_NOW = RULES.schedule_start ? Math.max(1, Math.floor((Date.now() - new Date(RULES.schedule_start).getTime()) / 6048e5) + 1) : 1
  const CHAOS = w => new Set(CARD_TABLE.filter(c => c.status === "used" && c.used_week === w && c.card_id).map(c => c.card_id))
  const MY_LEDGER = (myLedgerQ.data || []).filter(l => l.team_id === TEAMS[ME]?.id)
  const RESTS = restQ.data || [], ITEMS = itemsQ.data || []
  const COINS = Object.fromEntries((coinsQ.data || []).map(r => [r.team_id, r.coins]))
  const MY_COINS = MY_LEDGER.reduce((s, l) => s + (l.delta || 0), 0)
  return {
    FORMAT, GENERAL, CKEYS: KEYS, TOTAL_WEEKS, weekHidden, revealLabel, revealAt, predDeadline, PRED_LOCKS, DRAFT_SHINY, CARD_DEFS, CARD_TABLE, WEEK_NOW, CHAOS, MY_LEDGER, MY_COINS, RESTS, ITEMS, COINS,
    SEASON: season, RULES, CONF, CONFS: confs, TEAMS, ABBR, UNASSIGNED: unassigned,
    RAW_MATCHES, MATCH_IDS, GAMES, DQ_BOTH, PENDING, WEEKS, PROFILES, CHAMPIONS_ID,
    MONS, MONS_FULL, KD_BEST, POOL, SPRITE, POINTS, TYPES, DRAFT_ORDER, DRAFT_ROUNDS, PLAYOFFS, SEEDS, HOF,
    TX: txQ.data || [], WAIVERS: waiversQ.data || [], ESCAPES: escQ.data || [],
    // proximo evento: el que configura el admin mientras no haya pasado (12 h de gracia); si ya paso, el siguiente revelado de jornada o cierre de pronosticos
    NEXT_EVENT: (() => {
      const ne = season.next_event
      if (ne && ne.label && (!ne.at || new Date(ne.at).getTime() > Date.now() - 12 * 36e5)) return ne
      if (season.is_active === false) return null
      const now = Date.now(), evs = []
      for (let w = 1; w <= TOTAL_WEEKS; w++) {
        const r = revealAt(w); if (r && r.getTime() > now) evs.push({ at: r.toISOString(), label: `Se revela la jornada ${w}` })
        const d = predDeadline(w); if (d && d.getTime() > now && !weekHidden(w)) evs.push({ at: d.toISOString(), label: `Cierre de pronósticos · semana ${w}` })
      }
      evs.sort((a, b) => new Date(a.at) - new Date(b.at))
      return evs[0] || null
    })(), ME, ROLES, ROLE: role, PERMS, USER: session?.user || null,
    COPIES, OWNERS, MON_ID, NICKS, PREDS, PRED_TABLE, PRED_WEEKS, POSTS, ALL_MATCHES: matchesQ.data || [],
    THEME: { rojo: CONF.rojo.hex, verde: CONF.azul.hex, volt: theme.accent || "#FFB62E", azul: theme.immune || null },
    IS_ARCHIVE: !season.is_active, HAS_GAMES: RAW_MATCHES.length > 0
  }
}
