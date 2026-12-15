import "./styles.css"
import { supabase } from "./supabase.js"
import { loadSeasons, pickSeason, loadSeason } from "./data.js"
import { installHooks, afterApp } from "./actions.js"

const STATUS = { setup: "Pretemporada", draft: "Draft", regular: "Fase regular", playoffs: "Playoffs", finished: "Finalizada" }

const boot = document.createElement("div")
boot.className = "boot"
boot.innerHTML = "<div><b>PPV Draft League</b>Cargando temporada…</div>"
document.body.prepend(boot)

function applyTheme(P) {
  const r = document.documentElement.style
  r.setProperty("--rojo", P.THEME.rojo)
  r.setProperty("--verde", P.THEME.verde)
  r.setProperty("--volt", P.THEME.volt)
  if (P.THEME.azul) r.setProperty("--azul", P.THEME.azul)
}

function setText(sel, txt) { const el = document.querySelector(sel); if (el) el.textContent = txt }

function applyChrome(P) {
  const nc = document.getElementById("navCards"); if (nc) nc.hidden = !P.RULES?.cards_enabled
  const S = P.SEASON, st = STATUS[S.status] || ""
  const label = `Temporada ${S.number}${S.subtitle ? " · " + S.subtitle : ""}`
  document.title = `PPV Draft League · Temporada ${S.number}`
  setText("#brandSeason", label)
  document.querySelectorAll(".sl").forEach(e => { e.textContent = label })
  document.querySelectorAll(".cn-r").forEach(e => { e.textContent = P.CONF.rojo.name })
  document.querySelectorAll(".cn-a").forEach(e => { e.textContent = P.CONF.azul.name })
  document.querySelectorAll(".sl-n").forEach(e => { e.textContent = `Temporada ${S.number}` })
  setText(".hero .season .a i", `Temporada ${S.number}`)
  setText(".hero .season .b i", st)
  const n = P.TEAMS.length
  const lede = document.querySelector(".hero .lede")
  if (lede) lede.textContent = `${n || "Los"} entrenadores, dos conferencias y un solo campeon. Cada draft construye historias, cada trade redefine destinos y cada batalla acerca al titulo.`
  const stats = document.querySelectorAll("#page-home .strip .stat b")
  const vals = [n, P.CONFS.length || 2, P.WEEKS || P.RULES.regular_weeks || "—", P.RULES.playoff_teams || 8]
  stats.forEach((b, i) => { if (vals[i] != null) b.textContent = vals[i] })
  // fase actual en "Del draft al titulo"
  const phase = { setup: 0, draft: 0, regular: 1, playoffs: 2, finished: 2 }[S.status] ?? 0
  document.querySelectorAll("#page-home .format .step").forEach((s, i) => {
    s.classList.toggle("now", i === phase)
    const lab = s.querySelector(".label"); if (lab) lab.textContent = i === phase ? (S.status === "finished" ? "Terminado" : "En curso") : `Fase ${i + 1}`
  })
  const cta = document.querySelector(".hero .cta .btn")
  if (cta && !["playoffs", "finished"].includes(S.status)) { cta.textContent = S.status === "regular" ? "Ver matches" : "Ver el draft"; cta.href = S.status === "regular" ? "#matches" : "#draft" }
  // MVP de la temporada (antes estaba fijo en el HTML)
  const top = P.MONS_FULL[0], mvp = document.querySelector("#page-home .mvp")
  if (mvp) {
    if (!top) {
      mvp.innerHTML = `<div><div class="label">Lider en KOs · ${label}</div><h3>Por definir</h3><p style="color:var(--mute)">Cuando se juegue la primera semana aqui aparece el Pokemon con mas KOs.</p></div>`
    } else {
      const [name, g, k, d, ti, shiny] = top
      mvp.dataset.k = k
      mvp.querySelector(".label").textContent = `Lider en KOs · Temporada ${S.number}`
      const nk = ti != null ? P.NICKS?.[ti]?.[name] : ""
      const h3 = mvp.querySelector("h3"); h3.textContent = (shiny ? "✦ " : "") + (nk || name)
      if (nk) { const sm = document.createElement("small"); sm.className = "sp-mvp"; sm.textContent = (shiny ? "✦ " : "") + name; h3.textContent = nk; h3.append(sm) }
      const img = mvp.querySelector(".mvp-art"), id = window.__POKE_IDS?.[name]
      if (img) { if (P.SPRITE[name]) { img.src = P.SPRITE[name]; img.classList.add("boxi") } else img.remove() }
      const b = mvp.querySelectorAll(".kd b")
      ;[k, d, g, (k / (d || 1)).toFixed(2)].forEach((v, i) => { if (b[i]) b[i].textContent = v })
    }
  }
  setText("#page-home .legend span:nth-child(2)", `Victoria = ${P.RULES.points_win} pts`)
  // barra de archivo y selector de temporada
  const bar = document.getElementById("seasonBar")
  const active = P.SEASONS.find(s => s.is_active)
  if (P.IS_ARCHIVE) {
    bar.hidden = false
    bar.innerHTML = `Archivo · estas viendo la Temporada ${S.number}${active ? `<a href="/#home">Ir a la Temporada ${active.number}</a>` : ""}`
  }
  // sin equipo (visitante o cuenta sin equipo) la ficha es un boton con texto, no un escudo
  if (P.ME < 0) {
    const chip = document.getElementById("meChip")
    if (chip) {
      const label = P.USER ? "Mi cuenta" : "Entrar"
      chip.classList.add("guest")
      chip.setAttribute("aria-label", P.USER ? "Mi cuenta (sin equipo en esta temporada)" : "Iniciar sesion")
      chip.title = label
      chip.innerHTML = `<svg class="guest-ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg><span><b>${label}</b></span>`
    }
  }
  setText("#fTeams", String(P.TEAMS.length || "—"))
  // formato de temporada: textos de playoffs y de la tabla
  const one = (P.CKEYS || []).length === 1, po = P.RULES.playoff_teams || 8
  setText("#page-standings .label.count", P.GENERAL ? `Top ${po} de la tabla van a playoffs · Victoria = ${P.RULES.points_win} pts` : `Top ${Math.round(po / 2)} de cada conferencia van a playoffs · Victoria = ${P.RULES.points_win} pts`)
  const cv = document.querySelector('#sview [data-v="conf"]'); if (cv && one) cv.textContent = P.FORMAT === "pots" ? "Fase de liga" : "Tabla"
  if (one && lede) lede.textContent = `${n || "Los"} entrenadores, una sola tabla y un solo campeon. Cada draft construye historias, cada trade redefine destinos y cada batalla acerca al titulo.`
  setText("#fWeeks", P.WEEKS ? `${P.WEEKS} semanas` : "Por definir")
  fitNav()
  const dms = document.getElementById("drMineSec")
  if (dms) { if (P.ME < 0 || !P.DRAFT_ORDER.includes(P.ME)) dms.hidden = true; else setText("#drMineTeam", P.TEAMS[P.ME].n) }
  const has = x => P.PERMS.includes("all") || P.PERMS.includes(x)
  if (["admin.access","season.manage","pool.manage","draft.manage","results.approve","market.approve","roles.manage","content.manage"].some(has)) document.getElementById("navAdmin").hidden = false
  fitNav()
}

// barra de un solo renglon: si las secciones no caben, las ultimas pasan a "Mas"
function fitNav() {
  const nav = document.getElementById("mainNav"); if (!nav) return
  if (!window.__navOrder) window.__navOrder = [...nav.querySelectorAll("a[data-page]")].map(a => a.dataset.page)
  let more = nav.querySelector(".nav-more")
  if (!more) {
    more = document.createElement("div"); more.className = "nav-more"
    more.innerHTML = `<button type="button" aria-haspopup="true" aria-expanded="false">Mas ▾</button><div class="nav-more-m" role="menu"></div>`
    nav.appendChild(more)
    more.querySelector("button").addEventListener("click", e => { e.stopPropagation(); const o = more.classList.toggle("open"); e.currentTarget.setAttribute("aria-expanded", o) })
    document.addEventListener("click", () => more.classList.remove("open"))
    addEventListener("hashchange", () => { more.classList.remove("open"); markMore() })
    let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(fitNav, 120) })
    document.fonts?.ready.then(() => fitNav())
    addEventListener("load", () => fitNav())
  }
  const menu = more.querySelector(".nav-more-m")
  // devolver todo a la barra y volver a medir
  ;[...menu.children].forEach(a => { const ref = [...nav.querySelectorAll(":scope > a[data-page]")].find(x => (window.__navOrder || []).indexOf(x.dataset.page) > (window.__navOrder || []).indexOf(a.dataset.page)); nav.insertBefore(a, ref || more) })
  more.hidden = true
  if (getComputedStyle(nav).position === "absolute") return // menu movil
  nav.style.justifyContent = "flex-start"
  nav.style.flex = "1000 1 0" // medir contra todo el espacio libre, no contra el ancho del contenido
  const ORDER = ["media", "salon", "emporio", "reglas", "pokedex", "h2h", "trades", "draft", "admin", "playoffs", "teams", "matches", "standings", "home"]
  const all = [...nav.querySelectorAll(":scope > a[data-page]")]
  const idx = a => all.indexOf(a)
  const nextOut = () => { const vis = [...nav.children].filter(x => x !== more && !x.hidden && x.tagName === "A"); return ORDER.map(k => vis.find(a => a.dataset.page === k)).find(Boolean) || vis[vis.length - 1] }
  const links = () => [...nav.children].filter(x => x !== more && !x.hidden && x.tagName === "A")
  // ancho real de los links (con alineacion a la izquierda), dejando aire a los lados al centrar
  const overflow = () => {
    const kids = [...nav.children].filter(x => !x.hidden && getComputedStyle(x).display !== "none")
    const last = kids[kids.length - 1]; if (!last) return false
    return last.getBoundingClientRect().right - nav.getBoundingClientRect().left > nav.clientWidth - 16
  }
  if (!overflow()) { nav.style.justifyContent = ""; nav.style.flex = ""; return }
  more.hidden = false
  while (overflow() && links().length > 3) {
    const a = nextOut(); const after = [...menu.children].find(x => idx(x) > idx(a))
    menu.insertBefore(a, after || null)
  }
  nav.querySelectorAll(".nav-sep").forEach(s => { s.hidden = !s.nextElementSibling || s.nextElementSibling === more })
  nav.style.justifyContent = ""; nav.style.flex = ""
  markMore()
}
function markMore() {
  const more = document.querySelector(".nav-more"); if (!more) return
  more.classList.toggle("on", !!more.querySelector(".nav-more-m a.on"))
}

async function start() {
  const isRecovery = /type=recovery/.test(location.hash)
  // enlace de correo vencido o ya usado (p. ej. el filtro de spam lo abrio antes): Supabase regresa error_code
  const hp = new URLSearchParams(location.hash.replace(/^#/, ""))
  const authErr = hp.get("error_code") ? (hp.get("error_code") === "otp_expired" ? "El enlace del correo ya expiró o ya se usó. Pide uno nuevo aquí abajo y ábrelo desde el correo más reciente." : (hp.get("error_description") || "No se pudo validar el enlace del correo.").replace(/\+/g, " ")) : null
  try {
    let P
    if (window.__PPV_FIXTURE__) P = window.__PPV_FIXTURE__ // solo pruebas locales sin red
    else {
      const { data: { session } } = await supabase.auth.getSession()
      const seasons = await loadSeasons()
      if (!seasons.length) throw new Error("No hay temporadas")
      const season = pickSeason(seasons)
      P = await loadSeason(season, session)
      P.SEASONS = seasons
    }
    const { POKE_IDS } = await import("./pokeids.js")
    window.__POKE_IDS = POKE_IDS
    window.PPV = P
    applyTheme(P)
    installHooks(P)
    await import("./app.js")
    applyChrome(P)
    afterApp(P)
    if (isRecovery) { history.replaceState(null, "", "/#login"); window.PPV_ROUTE?.(); P.hooks.recovery() }
    else if (authErr) { history.replaceState(null, "", "/#login"); window.PPV_ROUTE?.(); P.hooks.authError?.(authErr) }
    document.body.classList.add("ready")
  } catch (e) {
    console.error(e)
    boot.classList.add("err")
    boot.innerHTML = `<div><b>No se pudo cargar</b>${String(e.message || e)}<br><br><a class="btn" href="/">Reintentar</a></div>`
  }
  supabase.auth.onAuthStateChange((ev, session) => {
    const before = window.PPV?.USER?.id || null, now = session?.user?.id || null
    if (ev === "PASSWORD_RECOVERY") { location.hash = "#login"; setTimeout(() => window.PPV?.hooks?.recovery?.(), 0); return }
    if ((ev === "SIGNED_IN" || ev === "SIGNED_OUT") && window.PPV && before !== now) location.reload()
  })
}
start()
