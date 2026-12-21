// Acciones reales del sitio (antes simuladas en el prototipo): sesion, reportes, FA, trades,
// sala del draft, archivo de temporadas y mecanica de escape.
import { supabase, rpc } from "./supabase.js"
import { renderAdmin } from "./admin.js"
import { avatarImg, openAvatarEditor } from "./avatar.js"
import { setupCards, renderEmporio, cardAnnounce, draftSlots, slotLocked, rosterCap, FA_CARDS, askConfirm, cardDef, cardFace } from "./emporio.js"
import { renderRules, setupRules } from "./reglas.js"
import { loadSeason } from "./data.js"

export const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]))
export const toast = m => { const t = document.getElementById("toast"); if (!t) return; t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3600) }
const STATUS = { setup: "Pretemporada", draft: "Draft", regular: "Fase regular", playoffs: "Playoffs", finished: "Finalizada" }

let P
export const can = perm => !!P && (P.PERMS.includes("all") || P.PERMS.includes(perm))
const team = i => P.TEAMS[i]
const myTeam = () => P.ME >= 0 ? P.TEAMS[P.ME] : null
const roster = i => (P.PROFILES[i] || [])[5] || []

export function modal(html, cc) {
  const d = document.getElementById("drawer")
  d.innerHTML = `<div class="panel" role="dialog" aria-modal="true" style="--cc:${cc || "var(--volt)"}"><button type="button" class="close" data-x>Cerrar</button>${html}</div>`
  d.hidden = false
  d.onclick = e => { if (e.target === d || e.target.closest("[data-x]")) close() }
  const close = () => { d.hidden = true; d.innerHTML = ""; d.onclick = null }
  return { el: d.querySelector(".panel"), close }
}

// ---------------- sesion ----------------
function renderLogin(mode = "in") {
  const el = document.getElementById("page-login")
  if (P.USER && mode !== "recovery") {
    el.innerHTML = `<section class="block"><div class="wrap login-box card-a"><h3>Sesion iniciada</h3><p>${esc(P.USER.email)}</p>
      <p class="hint">${P.ME >= 0 ? `Tu equipo: <b>${esc(myTeam().n)}</b>` : "Tu cuenta aun no esta ligada a un equipo en esta temporada. Pidele al admin que te asigne."}</p>
      <div class="acts"><a class="btn" href="#${P.ME >= 0 ? "mi-equipo" : "home"}">Continuar</a><button class="btn ghost" id="lgOut">Salir</button></div></div></section>`
    el.querySelector("#lgOut").onclick = logout
    return
  }
  const titles = { in: "Entrar", up: "Crear cuenta", reset: "Recuperar contrasena", recovery: "Nueva contrasena" }
  el.innerHTML = `<section class="block"><div class="wrap login-box card-a">
    <h3>${titles[mode]}</h3>
    <form id="lgForm" class="fgrid" style="grid-template-columns:1fr">
      ${mode !== "recovery" ? `<label class="fld"><span>Correo</span><input type="email" name="email" required autocomplete="email"></label>` : ""}
      ${mode !== "reset" ? `<label class="fld"><span>Contrasena</span><input type="password" name="pw" required minlength="6" autocomplete="${mode === "in" ? "current-password" : "new-password"}"></label>` : ""}
      <div class="acts"><button class="btn" type="submit">${titles[mode]}</button></div>
      <p id="lgMsg"></p>
    </form>
    <div class="acts">
      ${mode !== "in" ? `<button class="btn ghost sm" data-m="in">Ya tengo cuenta</button>` : `<button class="btn ghost sm" data-m="up">Crear cuenta</button><button class="btn ghost sm" data-m="reset">Olvide mi contrasena</button>`}
    </div></div></section>`
  el.querySelectorAll("[data-m]").forEach(b => b.onclick = () => renderLogin(b.dataset.m))
  const msg = el.querySelector("#lgMsg")
  el.querySelector("#lgForm").onsubmit = async e => {
    e.preventDefault()
    const f = new FormData(e.target), email = f.get("email"), pw = f.get("pw")
    msg.className = ""; msg.textContent = "Un momento…"
    let r
    if (mode === "in") r = await supabase.auth.signInWithPassword({ email, password: pw })
    if (mode === "up") r = await supabase.auth.signUp({ email, password: pw, options: { emailRedirectTo: location.origin } })
    if (mode === "reset") r = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/" })
    if (mode === "recovery") {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { msg.className = "msg-err"; msg.textContent = "El enlace ya no es válido (expiró o ya se usó). Pide uno nuevo en \"Olvidé mi contraseña\" y ábrelo desde el correo más reciente."; return }
      r = await supabase.auth.updateUser({ password: pw })
    }
    if (r.error) {
      const em = String(r.error.message || ""), mailFail = /sending|recovery email|confirmation email|quota|smtp|rate limit/i.test(em) || r.error.status === 429 || (r.error.status >= 500 && (mode === "reset" || mode === "up"))
      msg.className = "msg-err"
      msg.textContent = mailFail ? "No se pudo mandar el correo: el servicio de correos de la liga llegó a su límite por ahora. Si ya te llegó un correo antes, usa el enlace más reciente (revisa spam); si no, avísale al comisionado para que te ayude o inténtalo más tarde." : em
      return
    }
    msg.className = "msg-ok"
    if (mode === "in") { msg.textContent = "Listo, entrando…"; location.hash = "#home"; location.reload() }
    if (mode === "up") msg.textContent = "Cuenta creada. Revisa tu correo para confirmarla y avisale al admin para que te ligue a tu equipo."
    if (mode === "reset") msg.textContent = "Te mandamos un correo con el enlace para cambiar tu contraseña. Si no aparece en unos minutos, revisa la carpeta de spam o correo no deseado."
    if (mode === "recovery") { msg.textContent = "Contrasena actualizada."; setTimeout(() => location.replace("/"), 900) }
  }
}
async function logout() { await supabase.auth.signOut(); location.hash = "#home"; location.reload() }

// ---------------- team sheets: subir, plazo y "Listo para jugar" ----------------
const fmtDL = d => d ? new Date(d).toLocaleString("es-MX", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Mexico_City" }) : "sin plazo"
const chaosOn = (w, id) => !!P.CHAOS && !!w && P.CHAOS(w).has(id)
function sheetBtn(p) {
  if (!P.RULES.sheets_enabled || P.IS_ARCHIVE || !p.id) return ""
  const mine = (p.a === P.ME || p.b === P.ME) && can("team.play")
  if (!mine && !can("results.approve")) return ""
  if (chaosOn(p.w, "cts-para-todos")) return `<span class="pill warn" title="Carta de caos: esta jornada nadie sube team sheet">CTS para todos</span>`
  return `<button type="button" class="btn ghost sm" data-sheet="${p.id}">${mine ? "Mi team sheet" : "Team sheets"}</button>`
}
async function signed(path) {
  if (!path) return ""
  const { data } = await supabase.storage.from("teamsheets").createSignedUrl(path, 3600)
  return data?.signedUrl || ""
}
async function openSheet(matchId) {
  let p = P.PENDING.find(x => x.id === matchId), done = false
  if (!p) { const r = (P.ALL_MATCHES || []).find(x => x.id === matchId); if (!r) return
    const a = P.TEAMS.findIndex(t => t.id === r.team_a), b = P.TEAMS.findIndex(t => t.id === r.team_b); if (a < 0 || b < 0) return
    p = { id: r.id, w: r.week, a, b, c: P.TEAMS[a].c }; done = r.status === "completed" }
  if (done) return openDoneSheet(p)
  const A = team(p.a), B = team(p.b), meId = myTeam()?.id
  const mineSide = p.a === P.ME ? "a" : p.b === P.ME ? "b" : null
  const [stQ, shQ, opQ] = await Promise.all([supabase.rpc("sheet_status", { p_match: matchId }), supabase.from("team_sheets").select("*").eq("match_id", matchId), supabase.rpc("sheet_opens_at", { p_match: matchId })])
  const st = stQ.data || [], sheets = shQ.data || []
  const stOf = t => st.find(x => x.team_id === t.id) || {}
  const open = st.length === 2 && st.every(x => x.ready)
  const mineSheet = sheets.find(x => x.team_id === meId) || {}
  const urls = {}; for (const sh of sheets) urls[sh.team_id] = await signed(sh.image_path)
  const rival = mineSide ? (mineSide === "a" ? B : A) : null
  const meSt = mineSide ? stOf(team(P.ME)) : {}, rvSt = rival ? stOf(rival) : {}
  const bothUp = st.length === 2 && st.every(x => x.uploaded)
  const opensAt = opQ.data ? new Date(opQ.data) : null, notYet = opensAt && opensAt > new Date()
  // estado de cada equipo: nunca se muestra el contenido, solo si ya subio y si ya quiere revelar
  const status = t => { const x = stOf(t); return `<div class="sh-st"><b>${esc(t.n)}</b>
      <span class="pill ${x.uploaded ? "ok" : ""}">${x.uploaded ? "Team sheet subido" : "Sin subir"}</span>
      ${x.uploaded ? `<span class="pill ${x.ready ? "ok" : ""}">${x.ready ? "Quiere revelar" : "Sin revelar"}</span>` : ""}</div>` }
  const view = t => { const sh = sheets.find(x => x.team_id === t.id); if (!sh) return `<div class="sh-view"><h4>${esc(t.n)}</h4><p class="hint">Sin team sheet.</p></div>`
    return `<div class="sh-view"><h4>${esc(t.n)}</h4>${sh.paste ? `<pre class="sh-paste">${esc(sh.paste)}</pre>` : ""}${urls[t.id] ? `<a href="${urls[t.id]}" target="_blank" rel="noopener"><img class="sh-img" src="${urls[t.id]}" alt="Team sheet de ${esc(t.n)}"></a>` : ""}</div>` }
  const myDL = mineSide ? meSt.deadline : st[0]?.deadline
  const late = myDL && new Date(myDL) < new Date()
  const win = !opensAt && !myDL ? "" : `<p class="sh-win">🗓 ${opensAt ? `Se sube desde el <b>${fmtDL(opensAt)}</b>` : "Se puede subir desde ya"}${myDL ? ` hasta el <b>${fmtDL(myDL)}</b>` : ", sin hora límite"} (hora del centro de México).</p>`
  // boton de revelar: aparece a los dos en cuanto los dos subieron
  const reveal = !mineSide || open ? "" : !meSt.uploaded ? ""
    : !rvSt.uploaded ? `<div class="sh-reveal wait"><b>🔒 Tu team sheet está guardado y solo tú lo puedes ver.</b><span>Cuando ${esc(rival.n)} suba el suyo, a los dos les aparece el botón para revelar.</span></div>`
    : meSt.ready ? `<div class="sh-reveal on"><b>Ya presionaste Revelar.</b><span>Falta que ${esc(rival.n)} lo presione para que se vean los dos.</span><button type="button" class="btn ghost sm" id="shReady" data-on="0">Cancelar</button></div>`
    : `<div class="sh-reveal go"><b>${esc(rival.n)} ya subió su team sheet.</b><span>${rvSt.ready ? `${esc(rival.n)} ya presionó Revelar: en cuanto lo presiones se ven los dos.` : "Cuando los dos presionen Revelar, se muestran los dos team sheets y ya no se pueden cambiar."}</span><button type="button" class="btn" id="shReady" data-on="1">👁 Revelar team sheets</button></div>`
  const form = mineSide && !open ? `<div class="sh-form"><h3>Tu equipo</h3>
      <p class="hint">Pega tu equipo de Pokémon Showdown o sube una imagen de Pokémon Champions. Nadie más lo ve hasta que los dos lo revelen. Si lo cambias, se quita tu Revelar.</p>
      ${notYet ? `<p class="pill warn">Todavía no abre: se puede subir desde el ${fmtDL(opensAt)}</p>` : `
      <label class="fld"><span>Paste de Showdown</span><textarea id="shPaste" class="inp" rows="10" spellcheck="false" ${late ? "disabled" : ""}>${esc(mineSheet.paste || "")}</textarea></label>
      <label class="fld"><span>Imagen (opcional)</span><input id="shImg" type="file" accept="image/*" ${late ? "disabled" : ""}></label>
      ${urls[meId] ? `<img class="sh-img sm" src="${urls[meId]}" alt="Tu imagen actual">` : ""}
      <div class="acts">${late ? `<span class="pill bad">Se cerró el plazo</span>` : `<button class="btn" id="shSave">${meSt.uploaded ? "Guardar cambios" : "Guardar equipo"}</button>`}<span id="shMsg"></span></div>`}</div>` : ""
  const m = modal(`<div class="label">Semana ${p.w} · Team sheets · Open Team Sheet</div><h2>${esc(A.n)} vs ${esc(B.n)}</h2>
    ${win}<div class="sh-sts">${status(A)}${status(B)}</div>
    ${open ? `<p class="pill ok" style="display:inline-block;margin:8px 0">Revelados: ya pueden jugar</p><div class="sh-grid">${view(A)}${view(B)}</div>`
      : !mineSide ? `<p class="hint">🔒 Los team sheets son privados: solo cada trainer ve el suyo hasta que los dos los revelen.${bothUp ? "" : " Todavía falta que alguien suba el suyo."}</p>` : reveal}
    ${form}`, P.CONF[A.c].v)
  const el = m.el, msg = el.querySelector("#shMsg")
  const err = e => { if (msg) { msg.className = "msg-err"; msg.textContent = e.message || String(e) } else toast(e.message || String(e)) }
  el.querySelector("#shSave")?.addEventListener("click", async () => {
    try {
      msg.className = ""; msg.textContent = "Guardando…"
      let path = mineSheet.image_path || null
      const f = el.querySelector("#shImg").files[0]
      if (f) {
        if (f.size > 6 * 1024 * 1024) throw new Error("La imagen pesa mas de 6 MB")
        const ext = (f.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "")
        path = `${P.SEASON.id}/${meId}/${matchId}-${Date.now()}.${ext}`
        const { error } = await supabase.storage.from("teamsheets").upload(path, f, { contentType: f.type, upsert: false })
        if (error) throw error
      }
      await rpc("save_team_sheet", { p_match: matchId, p_paste: el.querySelector("#shPaste").value, p_image_path: path })
      toast("Team sheet guardado. Solo tú lo ves hasta que los dos lo revelen."); openSheet(matchId)
    } catch (e) { err(e) }
  })
  el.querySelector("#shReady")?.addEventListener("click", async e => {
    try { const both = await rpc("set_sheet_ready", { p_match: matchId, p_ready: e.target.dataset.on === "1" })
      toast(both ? "¡Revelados! Ya pueden ver los dos team sheets y jugar." : e.target.dataset.on === "1" ? "Listo: en cuanto tu rival presione Revelar, se muestran los dos." : "Cancelaste Revelar."); openSheet(matchId)
    } catch (x) { err(x) }
  })
}

// serie ya aprobada: los team sheets se ven para todos
async function openDoneSheet(p) {
  const A = team(p.a), B = team(p.b)
  const { data } = await supabase.from("team_sheets").select("*").eq("match_id", p.id)
  const sheets = data || [], urls = {}; for (const sh of sheets) urls[sh.team_id] = await signed(sh.image_path)
  const view = t => { const sh = sheets.find(x => x.team_id === t.id)
    return `<div class="sh-view"><h4>${esc(t.n)}</h4>${!sh ? `<p class="hint">No subió team sheet.</p>` : `${sh.paste ? `<pre class="sh-paste">${esc(sh.paste)}</pre>` : ""}${urls[t.id] ? `<a href="${urls[t.id]}" target="_blank" rel="noopener"><img class="sh-img" src="${urls[t.id]}" alt="Team sheet de ${esc(t.n)}"></a>` : ""}`}</div>` }
  modal(`<div class="label">Semana ${p.w} · Team sheets · serie terminada</div><h2>${esc(A.n)} vs ${esc(B.n)}</h2>
    <p class="hint">La serie ya se aprobó: los team sheets quedan públicos para toda la liga.</p><div class="sh-grid">${view(A)}${view(B)}</div>`, P.CONF[A.c].v)
}

// ---------------- editar perfil del equipo (lo aprueba el comisionado) ----------------
window.__editProfile = ti => {
  if (ti !== P.ME || !can("team.play") || P.IS_ARCHIVE) return ""
  const pend = P.MY_PROFILE_REQ
  return `<button type="button" class="btn ghost" data-editprof>✎ Editar perfil</button>${pend ? `<span class="pill warn" title="Lo revisa el comisionado">Cambio en revisión</span>` : ""}`
}
async function loadMyProfileReq() {
  if (!P.USER || P.ME < 0) return
  const { data } = await supabase.from("profile_requests").select("*").eq("status", "pending").eq("team_id", myTeam().id).maybeSingle()
  P.MY_PROFILE_REQ = data || null
}
function openProfileEdit() {
  const t = myTeam(); if (!t) return
  const cur = P.MY_PROFILE_REQ || {}
  const v = (k, d) => esc(cur[k] ?? d ?? "")
  const pr = (P.PROFILES || {})[P.ME] || []
  const names = [...new Set([...(P.POOL || []).map(p => p[0]), ...Object.keys(P.SPRITE || {})])].sort()
  const m = modal(`<div class="label">${esc(t.n)} · Perfil</div><h2>Editar perfil</h2>
    <p class="hint">Los cambios llegan al comisionado y se publican cuando los aprueba.${P.MY_PROFILE_REQ ? " Ya tienes un cambio en revisión: si envías otro, reemplaza al anterior." : ""}</p>
    <div class="fgrid">
      <label class="fld"><span>Nombre del trainer</span><input class="inp" id="pfCoach" maxlength="40" value="${v("coach_name", t.coach || pr[0])}"></label>
      <label class="fld"><span>Título</span><input class="inp" id="pfTitle" maxlength="60" placeholder="Ej. Point Prover" value="${v("coach_title", (t.title || pr[1]) && (t.title || pr[1]) !== "-" ? (t.title || pr[1]) : "")}"></label>
      <label class="fld"><span>Champions ID</span><input class="inp" id="pfCid" maxlength="24" inputmode="numeric" placeholder="0000 0000 0000" value="${v("champions_id", t.champions_id || (P.CHAMPIONS_ID || {})[P.ME])}"></label>
      <label class="fld"><span>Pokémon favorito</span><input class="inp" id="pfFav" maxlength="40" list="pfFavList" value="${v("favorite_pokemon", t.fav && t.fav !== "-" ? t.fav : "")}"><datalist id="pfFavList">${names.map(n => `<option value="${esc(n)}">`).join("")}</datalist></label>
    </div>
    <div class="acts"><button type="button" class="btn" id="pfSend">Enviar al comisionado</button><span id="pfMsg"></span></div>`, P.CONF[t.c]?.v)
  m.el.querySelector("#pfSend").onclick = async () => {
    const g = id => m.el.querySelector(id).value
    try {
      await rpc("request_profile_change", { p_coach: g("#pfCoach"), p_title: g("#pfTitle"), p_cid: g("#pfCid"), p_fav: g("#pfFav") })
      P.MY_PROFILE_REQ = { coach_name: g("#pfCoach"), coach_title: g("#pfTitle"), champions_id: g("#pfCid"), favorite_pokemon: g("#pfFav") }
      m.close(); toast("Cambio enviado. El comisionado lo revisa y aparece cuando lo apruebe.")
      const btn = document.querySelector("[data-editprof]"); if (btn && !btn.nextElementSibling?.classList.contains("pill")) btn.insertAdjacentHTML("afterend", '<span class="pill warn">Cambio en revisión</span>')
    } catch (e) { const x = m.el.querySelector("#pfMsg"); x.className = "msg-err"; x.textContent = e.message }
  }
}

// ---------------- Pocion (item "revive") ----------------
async function useRevive(restId) {
  const r = (P.RESTS || []).find(x => x.rest_id === restId)
  if (!confirm(`¿Usar una Poción en ${r?.pokemon_name || "este Pokémon"}? Deja de descansar y su contador vuelve a 0.`)) return
  try { await rpc("use_revive", { p_rest: restId }); toast("Poción usada: ya puede jugar."); location.reload() } catch (e) { toast(e.message) }
}

// ---------------- Matches: series por jugar + reporte ----------------
function pendingCard(p) {
  const A = team(p.a), B = team(p.b)
  const ok = !P.IS_ARCHIVE && (can("results.approve") || ((p.a === P.ME || p.b === P.ME) && can("team.play")))
  const when = p.at ? new Date(p.at).toLocaleString("es-MX", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Por jugar"
  const f = featOf(p.id)
  return `<article class="mc pend ${f ? "feat f-" + f : ""} ${p.a === P.ME || p.b === P.ME ? "mine" : ""}" style="--c:${P.CONF[p.c].v}">
    <div class="sides">
      <div class="side">${window.__crest(A)}<a class="nm" href="#team-${slugT(A)}"><span class="full">${esc(A.n)}</span><span class="short">#${esc(A.ab)}</span></a></div>
      <div class="side">${window.__crest(B)}<a class="nm" href="#team-${slugT(B)}"><span class="full">${esc(B.n)}</span><span class="short">#${esc(B.ab)}</span></a></div>
    </div>
    <div class="meta">${featTag(p.id)}<span class="label">${esc(when)}</span>${featSet(p.id)}${sheetBtn(p)}<button type="button" class="btn ghost sm" data-obsp="${p.id}" title="Overlay y pantalla de inicio para transmitir en OBS">🎥 Overlay OBS</button>${p.reported ? `<span class="pill warn">Reporte en revisión</span>` : ok ? `<button type="button" class="btn sm" data-report="${p.id}" title="Lo da de alta el ganador">Reportar victoria</button>` : ""}${!P.IS_ARCHIVE && can("results.approve") ? `<button type="button" class="btn ghost sm dq-btn" data-dq="${p.id}" title="Solo admin: descalificar">🚫 DQ</button>` : ""}</div></article>`
}
// ---------------- avatares ----------------
function avatarBlock(ti, panel) {
  const t = P.TEAMS[ti]; if (!t) return ""
  const mine = ti === P.ME && !P.IS_ARCHIVE, admin = can("season.manage")
  return `<div class="p-avatar ${panel ? "in-panel" : ""}" data-avti="${ti}"><div class="av-frame">${avatarImg(t.avatar, { seed: t.id, title: `Avatar de ${t.coach || t.n}` })}</div>
    ${mine || admin ? `<button type="button" class="btn ghost sm" data-avedit="${ti}">✎ ${mine ? "Editar mi avatar" : "Editar avatar"}</button>` : ""}</div>`
}
window.__avatarBlock = avatarBlock
// por si el perfil se pinto antes de que cargara esto
function injectAvatars() {
  const ph = document.querySelector("#page-profile .p-hero .p-id")
  if (ph && !ph.querySelector(".p-avatar")) { const m = location.hash.match(/^#team-(.+)$/); const ti = m ? P.TEAMS.findIndex(t => slugT(t) === m[1]) : -1; if (ti >= 0) ph.insertAdjacentHTML("beforeend", avatarBlock(ti)) }
  const mh = document.querySelector("#page-mi-equipo .mine-id")
  if (mh && P.ME >= 0 && !mh.querySelector(".p-avatar")) mh.insertAdjacentHTML("beforeend", avatarBlock(P.ME, true))
}
window.addEventListener("hashchange", () => setTimeout(() => { try { injectAvatars() } catch (e) { } }, 60))
function editAvatar(ti) {
  const t = P.TEAMS[ti]; if (!t) return
  openAvatarEditor({ modal, current: t.avatar, seed: t.id, name: t.coach || t.n, onSave: async av => {
    await rpc("save_avatar", { p_team: t.id, p_avatar: av })
    t.avatar = av
    document.querySelectorAll(`.p-avatar[data-avti="${ti}"] .av-frame`).forEach(f => { f.innerHTML = avatarImg(av, { seed: t.id, title: `Avatar de ${t.coach || t.n}` }) })
    toast("Avatar guardado.")
  } })
}

// ---------------- partido de apertura y de cierre de cada semana ----------------
const FEAT = { open: { ic: "🌙", t: "Thursday Night PPV", d: "Jueves o viernes" }, close: { ic: "🌙", t: "Monday Night PPV", d: "Lunes" } }
const featOf = id => (P.ALL_MATCHES || []).find(m => m.id === id)?.feature || null
function featTag(id) { const f = featOf(id); return f ? `<span class="feat-tag f-${f}" title="${FEAT[f].d}">${FEAT[f].ic} ${FEAT[f].t}</span>` : "" }
// el admin elige cual es la apertura y cual el cierre
function featSet(id) {
  if (P.IS_ARCHIVE || !can("results.approve")) return ""
  const f = featOf(id)
  return `<div class="feat-set" role="group" aria-label="Marcar partido"><button type="button" class="${f === "open" ? "on" : ""}" data-feat="${id}" data-kind="open" title="${f === "open" ? "Quitar Thursday Night PPV" : "Marcar como Thursday Night PPV (jueves/viernes)"}">Thursday Night</button><button type="button" class="${f === "close" ? "on" : ""}" data-feat="${id}" data-kind="close" title="${f === "close" ? "Quitar Monday Night PPV" : "Marcar como Monday Night PPV (lunes)"}">Monday Night</button></div>`
}
async function setFeat(id, kind) {
  const cur = featOf(id), to = cur === kind ? null : kind
  try {
    await rpc("admin_set_feature", { p_match: id, p_kind: to })
    const m = P.ALL_MATCHES.find(x => x.id === id)
    if (to) P.ALL_MATCHES.forEach(x => { if (x.week === m.week && x.feature === to) x.feature = null })
    m.feature = to
    toast(to ? `Marcado como ${FEAT[to].t} de la semana ${m.week}.` : "Marca quitada.")
    try { window.__renderMatches?.() } catch (e) { }
    safeRun(leagueNews)
  } catch (e) { toast(e.message || String(e)) }
}

// ---------------- Home y panel: partidos estelares, cartas usadas y movimientos ----------------
const fdate = d => d ? new Date(d).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : ""
function featWeek() {
  // semana en juego; si ya terminaron sus estelares, la siguiente ya revelada
  const hid = w => P.weekHidden ? P.weekHidden(w) : false
  const has = w => (P.ALL_MATCHES || []).some(m => m.week === w && m.feature && (m.stage || "regular") === "regular")
  const w0 = Math.max(1, P.WEEK_NOW || 1)
  for (const w of [w0, w0 + 1]) if (has(w) && !hid(w)) return w
  return null
}
function featCard(m, big) {
  const ia = P.TEAMS.findIndex(t => t.id === m.team_a), ib = P.TEAMS.findIndex(t => t.id === m.team_b); if (ia < 0 || ib < 0) return ""
  const A = team(ia), B = team(ib), f = FEAT[m.feature], done = m.status === "completed"
  const ga = (m.games || []).filter(g => g.winner === "teamA").length, gb = (m.games || []).filter(g => g.winner === "teamB").length
  const side = (t, won) => `<a class="fs-team ${done && !won ? "lose" : ""}" href="#team-${slugT(t)}">${window.__crest(t)}<b>${esc(t.n)}</b></a>`
  return `<article class="feat-card f-${m.feature} ${big ? "big" : ""}" style="--ca:${P.CONF[A.c].v};--cb:${P.CONF[B.c].v}">
    <div class="fc-head"><span class="fc-ic">${f.ic}</span><div><span class="label">${f.t} · Semana ${m.week}</span><small>${done ? "Terminado" : f.d}</small></div></div>
    <div class="fc-vs">${side(A, m.winner === "teamA")}<span class="fc-mid num">${done ? (m.dq ? "DQ" : `${ga}-${gb}`) : "VS"}</span>${side(B, m.winner === "teamB")}</div>
    ${done ? "" : `<a class="link" href="#matches">Ver en Matches</a>`}</article>`
}
const SEEN_CARDS = "ppvCardsSeen"
const cardsSeen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_CARDS) || "[]")) } catch (e) { return new Set() } }
function newsCards() {
  const seen = cardsSeen(), me = myTeam()
  const used = (P.CARD_TABLE || []).filter(c => c.status === "used" && c.card_id).sort((a, b) => new Date(b.used_at || 0) - new Date(a.used_at || 0)).slice(0, 8)
  if (!P.RULES.cards_enabled) return ""
  return `<div class="m-card news-card" style="--c:var(--volt)"><span class="label">Cartas usadas</span>
    ${used.length ? used.map(c => { const d = cardDef(c.card_id), t = P.TEAMS.find(x => x.id === c.team_id)
      return `<div class="nw-it"><span class="nw-ic">${c.category === "chaos" ? "⚠" : "🃏"}</span><div><b>${esc(t?.n || "?")}</b> usó <b>${esc(d?.name || c.card_id)}</b><small>Jornada ${c.used_week || "?"}${c.used_at ? " · " + fdate(c.used_at) : ""} — ${esc(d?.effect || "")}${!seen.has(c.hand_id) && c.team_id !== me?.id ? ' <span class="pill ok">Nuevo</span>' : ""}</small></div></div>` }).join("") : "<p>Nadie ha usado cartas todavía.</p>"}
    <a class="link" href="#emporio">Ir al Emporio</a></div>`
}
const SEEN_TX = "ppvTxSeen"
function newsMoves(onlyMine) {
  const me = myTeam(), tn = id => P.TEAMS.find(t => t.id === id)?.n || "?"
  let seen = 0; try { seen = +localStorage.getItem(SEEN_TX) || 0 } catch (e) { }
  const ok = (P.TX || []).filter(t => t.status === "approved" && ["trade", "free_agent"].includes(t.type) && (!onlyMine || (me && (t.team_a === me.id || t.team_b === me.id))))
    .sort((a, b) => new Date(b.approved_at || b.created_at) - new Date(a.approved_at || a.created_at)).slice(0, 8)
  const it = t => { const at = t.approved_at || t.created_at, nw = new Date(at).getTime() > seen
    const what = t.type === "trade" ? `<b>${esc(tn(t.team_a))}</b> ⇄ <b>${esc(tn(t.team_b))}</b><small>${esc((t.give || []).join(", "))} por ${esc((t.receive || []).join(", "))}</small>`
      : `<b>${esc(tn(t.team_a))}</b> ${(t.receive || []).length ? `ficha a ${esc(t.receive.join(", "))}` : `libera a ${esc((t.give || []).join(", "))}`}<small>${(t.receive || []).length && (t.give || []).length ? `Suelta a ${esc(t.give.join(", "))}` : "Free agency"}${t.card_id ? ` · 🃏 ${esc(cardDef(t.card_id)?.name || "")}` : ""}</small>`
    return `<div class="nw-it"><span class="nw-ic">${t.type === "trade" ? "⇄" : "✚"}</span><div>${what}<small>Aprobado el ${fdate(at)}${nw ? ' <span class="pill ok">Nuevo</span>' : ""}</small></div></div>` }
  return `<div class="m-card news-card" style="--c:var(--verde)"><span class="label">${onlyMine ? "Tus movimientos aprobados" : "Movimientos aprobados"}</span>
    ${ok.length ? ok.map(it).join("") : "<p>Sin movimientos aprobados todavía.</p>"}<a class="link" href="#trades">Ver todo en Trades</a></div>`
}
function leagueNews() {
  if (P.IS_ARCHIVE) return
  const w = featWeek(), fm = w ? ["open", "close"].map(k => (P.ALL_MATCHES || []).find(m => m.week === w && m.feature === k && (m.stage || "regular") === "regular")).filter(Boolean) : []
  // Home: estelares arriba (despues de la franja) y cartas + movimientos mas abajo
  const home = document.getElementById("page-home")
  if (home) {
    home.querySelectorAll(".chaos-note").forEach(n => n.remove())
    let fs = document.getElementById("homeFeat")
    if (fm.length) {
      if (!fs) { fs = document.createElement("section"); fs.id = "homeFeat"; fs.className = "block feat-sec"; (home.querySelector(".strip") || home.querySelector(".hero"))?.after(fs) }
      fs.innerHTML = `<div class="wrap"><div class="sec-head"><div><div class="label">Semana ${w} · partidos estelares</div><h2>Thursday Night <em>PPV</em> · Monday Night <em>PPV</em></h2></div><a class="link" href="#matches">Ver todos los matches</a></div>
        <div class="feat-grid">${fm.map(m => featCard(m, true)).join("")}</div></div>`
    } else if (fs) fs.remove()
    let ns = document.getElementById("homeNews")
    if (!ns) { ns = document.createElement("section"); ns.id = "homeNews"; ns.className = "block news-sec"; ns.style.paddingTop = "0"
      const tbl = home.querySelector("#tables")?.closest("section"); (tbl || home.querySelector(".strip"))?.after(ns) }
    ns.innerHTML = `<div class="wrap"><div class="sec-head"><div><div class="label">Lo último de la liga</div><h2>Cartas y <em>movimientos</em></h2></div></div>
      <div class="news-grid">${newsCards()}${newsMoves(false)}</div></div>`
  }
  // Panel del trainer
  const host = document.querySelector("#page-mi-equipo .s-body")
  if (host && P.ME >= 0) {
    let ps = document.getElementById("mineNews")
    if (!ps) { ps = document.createElement("section"); ps.id = "mineNews"; ps.className = "news-sec"; const live = document.getElementById("mineLive"); live ? live.after(ps) : host.append(ps) }
    ps.innerHTML = `<div class="sec-head"><div><div class="label">Lo último de la liga</div><h2>Estelares, cartas y <em>movimientos</em></h2></div></div>
      ${fm.length ? `<div class="feat-grid sm">${fm.map(m => featCard(m, false)).join("")}</div>` : ""}
      <div class="news-grid">${newsCards()}${newsMoves(false)}</div>`
  }
  if (!window.__newsSeenT && ["#home", "", "#mi-equipo"].includes(location.hash)) { window.__newsSeenT = 1; markNewsSeen() }
}
// al entrar a Home o al panel, lo que ya se vio deja de marcarse como nuevo
function markNewsSeen() { setTimeout(() => { try {
  localStorage.setItem(SEEN_TX, String(Date.now()))
  const s = cardsSeen(); (P.CARD_TABLE || []).filter(c => c.status === "used").forEach(c => s.add(c.hand_id)); localStorage.setItem(SEEN_CARDS, JSON.stringify([...s].slice(-400)))
} catch (e) { } }, 6000) }
window.addEventListener("hashchange", () => { if (["#home", "", "#mi-equipo"].includes(location.hash)) markNewsSeen() })

// series ya aprobadas: team sheets para todos y, si fue DQ, el admin lo puede quitar
function doneExtras(m) {
  if (!m.id) return ""
  const sh = P.RULES.sheets_enabled ? `<button type="button" class="btn ghost sm" data-sheet="${m.id}">Team sheets</button>` : ""
  const un = m.dq && !P.IS_ARCHIVE && can("results.approve") ? `<button type="button" class="btn ghost sm" data-undodq="${m.id}">Quitar DQ</button>` : ""
  return sh || un ? `<div class="mc-ex">${sh}${un}</div>` : ""
}
function dqBothCard(d) {
  const A = team(d.a), B = team(d.b)
  return `<article class="mc mc-dq dq2" style="--c:${P.CONF[A.c].v}">
    <div class="sides">
      <div class="side lose">${window.__crest(A)}<a class="nm" href="#team-${slugT(A)}"><span class="full">${esc(A.n)}</span><span class="short">#${esc(A.ab)}</span></a><span class="sc num">DQ</span></div>
      <div class="side lose">${window.__crest(B)}<a class="nm" href="#team-${slugT(B)}"><span class="full">${esc(B.n)}</span><span class="short">#${esc(B.ab)}</span></a><span class="sc num">DQ</span></div>
    </div>
    <div class="meta"><span class="label" title="Ninguno de los dos suma puntos">DQ general</span>${doneExtras({ id: d.id, dq: "both" })}</div></article>`
}
async function openDQ(id) {
  const p = P.PENDING.find(x => x.id === id); if (!p) return
  const A = team(p.a), B = team(p.b)
  const m = modal(`<div class="label">Semana ${p.w} · Admin</div><h2>Dar DQ</h2><p>${esc(A.n)} vs ${esc(B.n)}</p>
    <div class="dq-opts">
      <button type="button" class="btn ghost" data-who="teamA"><b>${esc(A.n)} no se presentó</b><small>Gana ${esc(B.n)} 2-0 por DQ</small></button>
      <button type="button" class="btn ghost" data-who="teamB"><b>${esc(B.n)} no se presentó</b><small>Gana ${esc(A.n)} 2-0 por DQ</small></button>
      <button type="button" class="btn ghost" data-who="both"><b>DQ general</b><small>Ninguno suma puntos: cuenta como derrota para los dos</small></button>
    </div><p class="hint">Si había un reporte en revisión, se rechaza. El que no se presentó no recibe monedas por perder. Se puede quitar después.</p>`)
  m.el.querySelectorAll("[data-who]").forEach(b => b.onclick = async () => {
    const who = b.dataset.who, txt = who === "both" ? `DQ general en ${A.n} vs ${B.n} (nadie suma puntos)` : `DQ a ${who === "teamA" ? A.n : B.n} (gana ${who === "teamA" ? B.n : A.n} 2-0)`
    if (!confirm(`¿Seguro que quieres dar ${txt}?`)) return
    try { await rpc("admin_dq", { p_match: id, p_who: who }); m.close(); toast("DQ aplicado. Actualizando…"); setTimeout(() => location.reload(), 700) }
    catch (e) { toast(e.message || String(e)) }
  })
}
async function undoDQ(id) {
  if (!confirm("¿Quitar el DQ? La serie vuelve a quedar por jugar.")) return
  try { await rpc("admin_undo_dq", { p_match: id }); toast("DQ quitado. Actualizando…"); setTimeout(() => location.reload(), 700) }
  catch (e) { toast(e.message || String(e)) }
}
const slugT = t => t.n.toLowerCase().replace(/\s+/g, "-")

function openReport(matchId) {
  const p = P.PENDING.find(x => x.id === matchId); if (!p) return
  const BO1 = chaosOn(p.w, "semana-singles"), A = team(p.a), B = team(p.b), BO = BO1 ? 1 : (P.RULES.best_of || 3)
  const sideTbl = (ti, key) => {
    const mons = roster(ti).map(r => r[0])
    const tid = team(ti).id, rests = P.RULES.rest_enabled ? (P.RESTS || []).filter(x => x.team_id === tid && x.resting) : []
    const off = n => rests.some(x => x.pokemon_name === n)
    return `<div class="rp-side" style="--c:${P.CONF[team(ti).c].v}"><h4>${esc(team(ti).n)}</h4>
      <div class="rp-scroll"><table class="rp-tbl"><thead><tr><th>Pokemon</th>${Array.from({ length: BO }, (_, g) => `<th colspan="3" class="g0">Juego ${g + 1}</th>`).join("")}</tr>
      <tr><th></th>${Array.from({ length: BO }, () => `<th class="g0" title="Jugó">✓</th><th title="KOs">K</th><th title="Cayó">D</th>`).join("")}</tr></thead>
      <tbody>${mons.map(n => { const d = off(n) ? " disabled" : ""; return `<tr${d ? ' class="resting" title="Esta descansando: no puede jugar esta serie"' : ""}><td>${esc(n)}${d ? ' <span class="pill warn">Descansa</span>' : ""}</td>${Array.from({ length: BO }, (_, g) =>
        `<td class="g0"><input type="checkbox" data-s="${key}" data-n="${esc(n)}" data-g="${g}" data-f="in"${d}></td><td><input type="number" min="0" max="6" value="0" data-s="${key}" data-n="${esc(n)}" data-g="${g}" data-f="k"${d}></td><td><input type="number" min="0" max="1" value="0" data-s="${key}" data-n="${esc(n)}" data-g="${g}" data-f="d"${d}></td>`).join("")}</tr>` }).join("")}</tbody></table></div></div>`
  }
  const m = modal(`<div class="label">Semana ${p.w} · Reportar serie${BO1 ? " · al mejor de 1" : ""}</div><h2>${esc(A.n)} vs ${esc(B.n)}</h2>${BO1 ? `<p class="rp-bo1">⚠ Esta jornada se jugó la carta de caos <b>Mejor de 1</b>: la serie es a un solo juego.</p>` : ""}
    <div class="rp-grid">
      <div class="card-a"><h3>Juegos</h3><div class="rp-games">${Array.from({ length: BO }, (_, g) => `
        <div class="rp-game"><b class="rp-gn">Juego ${g + 1}</b>
        <label class="fld"><span>Ganador</span><select data-gw="${g}"><option value="">${g < Math.ceil(BO / 2) ? "Elige" : "No se jugó"}</option><option value="teamA">${esc(A.n)}</option><option value="teamB">${esc(B.n)}</option></select></label>
        <label class="fld"><span>Replay</span><input type="url" data-gr="${g}" placeholder="https://youtu.be/..."></label></div>`).join("")}</div></div>
      ${sideTbl(p.a, "a")}${sideTbl(p.b, "b")}
      <p class="hint" style="color:var(--mute)">La victoria la da de alta el ganador. Marca ✓ en cada juego en que salio el Pokemon y anota sus KOs (K) y si cayo (D). Los faints cuentan para la regla de escape${P.RULES.faint_limit ? ` (limite: ${P.RULES.faint_limit})` : ""}.${P.RULES.rest_enabled ? " Los games y faints tambien cuentan para el descanso; los que estan descansando no pueden jugar." : ""}</p>
      <div class="acts"><button class="btn" id="rpSend">Enviar reporte</button><span id="rpMsg"></span></div>
    </div>`, P.CONF[A.c].v)
  const el = m.el
  el.classList.add("rp-panel")
  el.querySelectorAll('input[data-f="k"],input[data-f="d"]').forEach(i => i.addEventListener("input", () => {
    const c = el.querySelector(`input[data-f="in"][data-s="${i.dataset.s}"][data-n="${CSS.escape(i.dataset.n)}"][data-g="${i.dataset.g}"]`)
    if (c && +i.value > 0) c.checked = true
  }))
  el.querySelector("#rpSend").onclick = async () => {
    const msg = el.querySelector("#rpMsg")
    const games = []
    for (let g = 0; g < BO; g++) {
      const w = el.querySelector(`[data-gw="${g}"]`).value, r = el.querySelector(`[data-gr="${g}"]`).value.trim()
      if (w) { if (!r) { msg.className = "msg-err"; msg.textContent = `Falta el replay del juego ${g + 1}`; return } games.push({ winner: w, replay: r }) }
    }
    const need = Math.ceil(BO / 2), wa = games.filter(x => x.winner === "teamA").length, wb = games.filter(x => x.winner === "teamB").length
    if (wa !== need && wb !== need) { msg.className = "msg-err"; msg.textContent = `Un equipo debe ganar ${need} juegos`; return }
    const side = key => {
      const by = {}
      el.querySelectorAll(`input[data-f="in"][data-s="${key}"]`).forEach(c => {
        if (!c.checked) return
        const n = c.dataset.n, g = +c.dataset.g
        if (g >= games.length) return
        const k = +el.querySelector(`input[data-f="k"][data-s="${key}"][data-n="${CSS.escape(n)}"][data-g="${g}"]`).value || 0
        const d = +el.querySelector(`input[data-f="d"][data-s="${key}"][data-n="${CSS.escape(n)}"][data-g="${g}"]`).value || 0
        ;(by[n] = by[n] || []).push({ game: g + 1, kills: k, deaths: Math.min(1, d) })
      })
      return Object.entries(by).map(([name, gs]) => ({ name, games: gs }))
    }
    try {
      msg.className = ""; msg.textContent = "Enviando…"
      await rpc("submit_report", { p_match_id: p.id, p_games: games, p_team_a_data: side("a"), p_team_b_data: side("b"), p_winner: wa === need ? "teamA" : "teamB" })
      m.close(); toast("Reporte enviado. El admin lo revisa y lo aprueba.")
    } catch (e) { msg.className = "msg-err"; msg.textContent = e.message }
  }
}

// ---------------- Free agency ----------------
// carta de caos "Sin cambios" activa esta jornada: no hay trades ni free agency
const noMoves = () => !!P.CHAOS && P.CHAOS(P.WEEK_NOW || 1).has("semana-sin-velocidad")
const NO_MOVES_MSG = "Esta jornada se jugó la carta Sin cambios: nadie puede hacer trades ni cambios con free agency."
// cartas de fichaje que tengo en la mano y no estan apartadas en otra solicitud
function faCards() {
  const me = myTeam(); if (!me || !P.RULES.cards_enabled) return []
  return (P.CARD_TABLE || []).filter(c => c.team_id === me.id && c.status === "held" && FA_CARDS.includes(c.card_id)
    && !(P.TX || []).some(t => t.card_hand_id === c.hand_id && t.status === "pending_admin"))
}
const CARD_FA_NOTE = { "rebaja": "Este Pokémon te cuesta 1 punto menos.", "rebaja-doble": "Este Pokémon te cuesta 2 puntos menos.", "fichaje-tardio": "El comisionado verá que la usaste y puede aprobar tu cambio aunque esté fuera de horario.", "fichaje-sin-castigo": "Al aprobarse no te vas al final del orden de waivers. Toda la liga verá que la usaste.", "repetido-extra": "Puedes pasar el límite de repetidos y este repetido cuesta lo normal (sin sobrecosto)." }
function requestFA(name) {
  if (P.IS_ARCHIVE) return toast("Esta temporada ya termino.")
  if (P.ME < 0) { location.hash = "#login"; return toast("Inicia sesion con tu cuenta de trainer.") }
  if (noMoves()) return toast(NO_MOVES_MSG)
  const me = myTeam(), maxp = me.maxp || P.RULES.max_points
  const mine = roster(P.ME), cost = P.COPIES[name]?.next ?? P.POINTS[name] ?? 0, base = P.POINTS[name] ?? cost
  const used = mine.reduce((s, r) => s + r[1], 0)
  const isCopy = (P.COPIES[name]?.taken || 0) > 0, cap = P.RULES.max_copies_per_team
  const myCopies = mine.filter(r => r[10]).length
  const atCap = isCopy && cap != null && myCopies >= cap
  const cards = faCards().filter(c => c.card_id !== "repetido-extra" || isCopy)
  const hasExtra = cards.some(c => c.card_id === "repetido-extra")
  if (atCap && !hasExtra) return toast(`${name} ya tiene dueño: seria una copia shiny y ya tienes el maximo de repetidos (${cap}).`)
  const priceWith = id => id === "rebaja" ? Math.max(0, cost - 1) : id === "rebaja-doble" ? Math.max(0, cost - 2) : id === "repetido-extra" ? base : cost
  const cardOpts = cards.length ? `<div class="card-a fa-cards"><h3>¿Quieres usar una carta?</h3><p class="hint">Solo 1 carta por jornada. Si te rechazan o echas para atrás la solicitud, la carta regresa a tu mano.</p>
    <div class="fa-card-opts">${atCap ? "" : `<label class="fa-copt"><input type="radio" name="faCard" value="" checked><span class="fa-copt-tx"><b>No usar carta</b><small>Cuesta ${cost} pts</small></span></label>`}
    ${cards.map((c, i) => { const d = cardDef(c.card_id); return `<label class="fa-copt"><input type="radio" name="faCard" value="${c.hand_id}"${atCap && i === cards.findIndex(x => x.card_id === "repetido-extra") ? " checked" : ""}${atCap && c.card_id !== "repetido-extra" ? " disabled" : ""}><span class="fa-copt-card">${cardFace(d)}</span><span class="fa-copt-tx"><b>${esc(d?.name || c.card_id)}</b><small>${CARD_FA_NOTE[c.card_id] || esc(d?.effect || "")}</small>${priceWith(c.card_id) !== cost ? `<span class="fa-copt-p"><s>${cost}</s> ${priceWith(c.card_id)} pts</span>` : ""}</span></label>` }).join("")}</div>
    ${atCap ? `<p class="hint">Ya tienes el máximo de repetidos: para fichar a ${esc(name)} necesitas usar <b>Repetido extra</b>.</p>` : ""}</div>` : ""
  const m = modal(`<div class="label">Free agency · waivers</div><h2>Fichar a ${esc(name)}${isCopy ? ' <span class="shiny-tag">✦ Shiny</span>' : ""}</h2>
    <p>Cuesta <b id="faCost">${cost} pts</b>${(P.COPIES[name]?.taken || 0) > 0 ? ` (copia ${P.COPIES[name].taken + 1} de ${P.COPIES[name].max}, con sobrecosto)` : ""}. Usas ${used}/${maxp} pts y tienes ${mine.length}/${rosterCap(me.id)} Pokemon.${slotLocked() && rosterCap(me.id) < P.RULES.roster_size ? ` <a href="#emporio">El lugar ${P.RULES.roster_size} se desbloquea en el Emporio.</a>` : ""}</p>
    ${cardOpts}
    <div class="card-a"><h3>¿A quien sueltas?</h3><p class="hint">Opcional si tienes lugar y puntos.</p>
    <div class="fgrid">${mine.map(r => `<label class="fld chk"><input type="checkbox" value="${esc(r[0])}"><span>${r[10] ? "✦ " : ""}${esc(r[0])} · ${r[1]} pts${r[10] ? " · repetido" : ""}</span></label>`).join("") || "<p>Roster vacio</p>"}</div>${mine.some(r => r[10]) ? `<p class="hint">Si sueltas a tu repetido (✦), tienes que esperar una semana entera para agarrar otro repetido.</p>` : ""}</div>
    <div class="acts"><button class="btn" id="faGo">Enviar solicitud</button><span id="faMsg"></span></div>`)
  const pick = () => m.el.querySelector('input[name="faCard"]:checked')?.value || null
  const upd = () => { const h = pick(), c = h && cards.find(x => x.hand_id === h), p = c ? priceWith(c.card_id) : cost
    m.el.querySelector("#faCost").innerHTML = p !== cost ? `<s>${cost}</s> ${p} pts` : `${cost} pts` }
  m.el.querySelectorAll('input[name="faCard"]').forEach(r => r.addEventListener("change", upd)); upd()
  m.el.querySelector("#faGo").onclick = async () => {
    const give = [...m.el.querySelectorAll("input[type=checkbox]:checked")].map(c => c.value)
    const msg = m.el.querySelector("#faMsg"), hand = pick(), card = hand && cards.find(x => x.hand_id === hand)
    if (atCap && !card) { msg.className = "msg-err"; msg.textContent = "Necesitas usar Repetido extra para este fichaje."; return }
    if (card) {
      const d = cardDef(card.card_id)
      m.close()
      const a = await askConfirm({ color: "var(--volt)", kicker: "Usar carta", title: `¿Seguro que quieres usar ${esc(d?.name || "")}?`, ok: "Sí, usarla y enviar",
        html: `<div class="emp-ask-row"><div class="emp-ask-pack">${cardFace(d)}</div><div><p>Fichar a <b>${esc(name)}</b>${give.length ? ` soltando a <b>${esc(give.join(", "))}</b>` : ""} por <b>${priceWith(card.card_id)} pts</b>.</p><p>${CARD_FA_NOTE[card.card_id] || ""}</p><p class="hint">Cuenta como tu carta de la jornada. Si el comisionado rechaza la solicitud o la echas para atrás, regresa a tu mano.</p></div></div>` })
      if (!a) return
      a.modal.close()
      try { await rpc("request_free_agent", { p_team_id: me.id, p_give: give, p_receive: [name], p_card: hand }); toast(`Solicitud enviada con ${d?.name}. El comisionado la verá al revisar waivers.`); afterFA() }
      catch (e) { toast(e.message || String(e)) }
      return
    }
    try { await rpc("request_free_agent", { p_team_id: me.id, p_give: give, p_receive: [name] }); m.close(); toast("Solicitud enviada. Se resuelve por orden de waivers."); afterFA() }
    catch (e) { msg.className = "msg-err"; msg.textContent = e.message }
  }
}
// refleja la solicitud nueva sin recargar (tus solicitudes y la carta apartada)
async function afterFA() {
  const me = myTeam(); if (!me) return
  const { data } = await supabase.from("transactions").select("*").eq("season_id", P.SEASON.id).eq("team_a", me.id).eq("status", "pending_admin")
  P.TX = (P.TX || []).filter(t => !(t.team_a === me.id && t.status === "pending_admin")).concat(data || [])
  try { renderMyPending() } catch (e) { }
  try { renderEmporio() } catch (e) { }
}

// ---------------- descanso ----------------
function restRules() {
  const R = P.RULES, parts = []
  if (R.rest_after_games) parts.push(`${R.rest_after_games} games jugados`)
  if (R.rest_after_faints) parts.push(`${R.rest_after_faints} faints`)
  const n = R.rest_series || 1
  return `Al llegar a ${parts.join(" o a ")} un Pokemon descansa ${n === 1 ? "la siguiente serie" : `las siguientes ${n} series`} de su equipo y despues vuelve con el contador en 0.${R.rest_in_playoffs ? "" : " En playoffs no cuenta."}`
}
function restCard(me) {
  const R = P.RULES, rows = (P.RESTS || []).filter(x => x.team_id === me.id)
    .sort((a, b) => (b.resting - a.resting) || (b.games_since - a.games_since) || (b.faints_since - a.faints_since))
  const revives = (P.ITEMS || []).filter(i => i.team_id === me.id && i.item === "revive" && i.status === "held").length
  const near = x => (R.rest_after_games && x.games_since >= R.rest_after_games - 1) || (R.rest_after_faints && x.faints_since >= R.rest_after_faints - 1)
  const cnt = x => [R.rest_after_games ? `${x.games_since}/${R.rest_after_games} games` : "", R.rest_after_faints ? `${x.faints_since}/${R.rest_after_faints} faints` : ""].filter(Boolean).join(" · ")
  return `<div class="m-card rest-card" style="--c:var(--azul)"><span class="label">Descanso</span><p>${restRules()}</p>
    <div class="risk">${rows.map(x => `<div class="r ${x.resting || near(x) ? "hot" : ""}"><span style="min-width:140px">${esc(x.pokemon_name)}</span>
      ${x.resting ? `<span class="pill warn">Descansa ${x.series_left === 1 ? "1 serie" : x.series_left + " series"}</span>${revives && x.rest_id ? `<button type="button" class="btn sm" data-revive="${x.rest_id}" style="margin-left:6px">Usar Poción</button>` : ""}` : `<b class="num" style="margin-left:auto">${cnt(x)}</b>`}</div>`).join("") || "<p>Tu roster esta vacio.</p>"}</div>
    ${R.cards_enabled ? `<p class="hint" style="margin-top:10px">Tienes <b>${revives}</b> ${revives === 1 ? "Poción" : "Pociones"}. ${revives ? "Úsala en un Pokémon que está descansando para que juegue." : R.revive_price != null ? `Se compra en el <a href="#emporio">Emporio</a> por ${R.revive_price} monedas.` : `Se venden en el <a href="#emporio">Emporio</a> (precio por definir).`}</p>` : ""}</div>`
}

// aviso en Pronosticos: cuanto se gana por acertar
function predCoinsNote() {
  const R = P.RULES
  if (!R.cards_enabled || !R.pred_coins_enabled || P.IS_ARCHIVE) return
  const tiers = (R.pred_coin_tiers || []).filter(t => t.coins > 0).slice().sort((a, b) => a.pct - b.pct)
  const host = document.querySelector("#page-pronosticos .s-body"); if (!host || !tiers.length || host.querySelector(".pred-coins")) return
  const mine = (P.MY_LEDGER || []).filter(l => /^pred_w/.test(l.reason))
  const n = document.createElement("section"); n.className = "pred-coins"
  n.innerHTML = `<div class="label">Premio en monedas del Emporio</div>
    <div class="pc-tiers">${tiers.map(t => `<span><b>${t.pct}%</b> de aciertos <i>→</i> <b class="c">+${t.coins}</b> ${t.coins === 1 ? "moneda" : "monedas"}</span>`).join("")}</div>
    <p>Se cobra al terminar cada jornada, con al menos ${R.pred_min_picks || 1} pronosticos. Tu propia serie no cuenta.${mine.length ? ` Llevas <b>${mine.reduce((s, l) => s + l.delta, 0)}</b> monedas ganadas pronosticando.` : ""} <a href="#emporio">Ir al Emporio</a></p>`
  host.prepend(n)
}

// ---------------- Mi equipo: trades, faints, escapes ----------------
async function mineExtras() {
  const host = document.querySelector("#page-mi-equipo .s-body"); if (!host || P.ME < 0) return
  const me = myTeam()
  const sec = document.createElement("section")
  sec.id = "mineLive"
  host.prepend(sec)
  const [faintsQ] = await Promise.all([supabase.rpc("roster_faints", { p_season: P.SEASON.id })])
  const faints = (faintsQ.data || []).filter(f => f.team_id === me.id).sort((a, b) => b.faints - a.faints)
  const lim = P.RULES.faint_limit
  const tx = P.TX.filter(t => t.status === "pending_player" && t.team_b === me.id)
  const minePend = P.TX.filter(t => ["pending_player", "pending_admin"].includes(t.status) && t.team_a === me.id)
  const tn = id => P.TEAMS.find(t => t.id === id)?.n || "?"
  const myEsc = P.ESCAPES.filter(e => e.team_id === me.id)
  const hist = P.TX.filter(t => (t.team_a === me.id || t.team_b === me.id) && ["approved", "rejected", "cancelled"].includes(t.status)).slice(0, 6)
  sec.innerHTML = `<div class="sec-head"><div><div class="label">${esc(STATUS[P.SEASON.status] || "")}</div><h2>Tu <em>mercado</em></h2></div>
      ${P.IS_ARCHIVE ? "" : `<button class="btn" id="tdNew">⇄ Proponer trade</button>`}</div>
    <div class="m-cards">
      <div class="m-card"><span class="label">Trades que te ofrecen</span>${tx.length ? tx.map(t => `<div class="q-item"><header><b>${esc(tn(t.team_a))}</b><span class="pill warn">Pendiente</span></header>
        <div class="mons">Te da: ${esc((t.give || []).join(", "))}</div><div class="mons">Pide: ${esc((t.receive || []).join(", "))}</div>
        <div class="acts"><button class="btn sm" data-acc="${t.id}">Aceptar</button><button class="btn ghost sm" data-dec="${t.id}">Rechazar</button></div></div>`).join("") : "<p>Nada por ahora.</p>"}</div>
      <div class="m-card"><span class="label">Tus solicitudes</span>${minePend.length ? minePend.map(t => `<div class="q-item" data-req="${t.id}"><header><b>${t.type === "trade" ? "Trade con " + esc(tn(t.team_b)) : "Free agency"}</b><span class="pill">${t.status === "pending_player" ? "Espera al otro trainer" : "Espera al admin"}</span></header>
        <div class="mons">Das: ${esc((t.give || []).join(", ") || "—")} · Recibes: ${esc((t.receive || []).join(", ") || "—")}${t.card_id ? ` · 🃏 ${esc(cardDef(t.card_id)?.name || t.card_id)}` : ""}</div>
        ${(t.type === "trade" && t.status === "pending_player") || (t.type === "free_agent" && t.status === "pending_admin") ? `<div class="acts"><button class="btn ghost sm" data-undo="${t.id}">↶ Echar para atrás</button></div>` : ""}</div>`).join("") : "<p>No tienes solicitudes abiertas.</p>"}
        ${hist.length ? `<div class="label" style="margin-top:14px">Ultimos movimientos</div>${hist.map(t => `<div class="mons" style="margin-top:6px"><span class="pill ${t.status === "approved" ? "ok" : t.status === "rejected" ? "bad" : ""}">${{ approved: "Aprobado", rejected: "Rechazado", cancelled: "Retirado" }[t.status] || t.status}</span>
          ${t.type === "escape" ? "Escape" : t.type === "trade" ? "Trade" : "FA"}: ${esc((t.receive || []).join(", ") || "—")}${(t.give || []).length ? " por " + esc(t.give.join(", ")) : ""}${t.note ? ` · <i>${esc(t.note)}</i>` : ""}</div>`).join("")}` : ""}</div>
      <div class="m-card" style="--c:var(--rojo)"><span class="label">Faints · regla de escape</span>
        ${lim ? `<p>Con <b>${lim} faints</b> un Pokemon se escapa y vuelve a waivers.${P.RULES.starters_per_team ? " Los starters no se escapan." : ""}</p><div class="risk">${faints.map(f => `<div class="r ${!f.is_starter && f.faints >= lim - 1 ? "hot" : ""}"><span style="min-width:120px">${esc(f.pokemon_name)}${f.is_starter ? ' <span class="pill ok">Starter</span>' : ""}</span><span class="bar"><i style="width:${f.is_starter ? 0 : Math.min(100, f.faints / lim * 100)}%"></i></span><b class="num">${f.is_starter ? "—" : f.faints + "/" + lim}</b></div>`).join("") || "<p>Sin faints todavia.</p>"}</div>`
        : "<p>La regla de escape no esta activa en esta temporada.</p>"}
        ${myEsc.length ? `<p class="hint" style="margin-top:10px">Se escaparon: ${myEsc.map(e => esc(e.pokemon?.name)).join(", ")}</p>` : ""}</div>
      ${P.RULES.rest_enabled ? restCard(me) : ""}
      ${P.RULES.starters_per_team ? `<div class="m-card" style="--c:var(--volt)"><span class="label">Starters · ${P.RULES.starters_per_team} por equipo</span>
        <p>Tu starter no se escapa aunque junte faints.${["setup", "draft"].includes(P.SEASON.status) ? " Puedes cambiarlo hasta que empiece la fase regular." : " Ya no se puede cambiar (solo el admin)."}</p>
        <div class="risk">${roster(P.ME).map(r => `<div class="r"><span style="min-width:140px">${esc(r[0])}</span>${r[9] ? '<span class="pill ok">Starter</span>' : ""}
          ${["setup", "draft"].includes(P.SEASON.status) || can("market.approve") ? `<button class="btn ${r[9] ? "ghost" : ""} sm" data-st="${r[8]}" data-on="${r[9] ? 0 : 1}" style="margin-left:auto">${r[9] ? "Quitar" : "Hacer starter"}</button>` : ""}</div>`).join("") || "<p>Tu roster esta vacio.</p>"}</div></div>` : ""}
    </div>`
  sec.onclick = async e => {
    const b = e.target.closest("button"); if (!b) return
    try {
      if (b.dataset.acc) { await rpc("accept_trade", { p_transaction_id: b.dataset.acc }); toast("Trade aceptado: ahora lo revisa el admin."); location.reload() }
      if (b.dataset.dec) { await rpc("decline_trade", { p_transaction_id: b.dataset.dec }); toast("Trade rechazado."); location.reload() }
      if (b.dataset.can) { await rpc("cancel_trade", { p_transaction_id: b.dataset.can }); toast("Solicitud retirada."); location.reload() }
      if (b.id === "tdNew") openTrade()
      if (b.dataset.st) { await rpc("set_starter", { p_roster_id: b.dataset.st, p_on: b.dataset.on === "1" }); toast("Starter actualizado."); location.reload() }
    } catch (err) { toast(err.message) }
  }
}

// los repetidos (shiny) no se pueden tradear: solo soltar
const tdItem = r => r[10]
  ? `<label class="fld chk" title="Los repetidos no se pueden tradear, solo soltar"><input type="checkbox" disabled><span style="opacity:.55">✦ ${esc(r[0])} · ${r[1]} · repetido, no se tradea</span></label>`
  : `<label class="fld chk"><input type="checkbox" value="${esc(r[0])}" data-p="${r[1]}"><span>${esc(r[0])} · ${r[1]}</span></label>`
function openTrade() {
  if (noMoves()) return toast(NO_MOVES_MSG)
  const opts = P.TEAMS.map((t, i) => [t, i]).filter(([, i]) => i !== P.ME)
  const m = modal(`<div class="label">Trade · diferencia maxima ${P.RULES.trade_max_diff} pts</div><h2>Proponer trade</h2>
    <label class="fld"><span>Con</span><select id="tdTeam">${opts.map(([t, i]) => `<option value="${i}">${esc(t.n)}</option>`).join("")}</select></label>
    <div class="fgrid" style="margin-top:14px;grid-template-columns:1fr 1fr">
      <div class="card-a"><h3>Das</h3><div id="tdGive">${roster(P.ME).map(tdItem).join("")}</div></div>
      <div class="card-a"><h3>Recibes</h3><div id="tdRecv"></div></div></div>
    <div class="acts"><b id="tdBal"></b><button class="btn" id="tdGo">Enviar propuesta</button><span id="tdMsg"></span></div>`)
  const el = m.el, sel = el.querySelector("#tdTeam")
  const fill = () => { el.querySelector("#tdRecv").innerHTML = roster(+sel.value).map(tdItem).join(""); bal() }
  const sum = id => [...el.querySelectorAll(`#${id} input:checked`)].reduce((s, c) => s + +c.dataset.p, 0)
  const bal = () => { const d = sum("tdGive") - sum("tdRecv"); el.querySelector("#tdBal").textContent = `Diferencia: ${d > 0 ? "+" : ""}${d} pts` }
  sel.onchange = fill; el.addEventListener("change", e => { if (e.target.type === "checkbox") bal() }); fill()
  el.querySelector("#tdGo").onclick = async () => {
    const give = [...el.querySelectorAll("#tdGive input:checked")].map(c => c.value), recv = [...el.querySelectorAll("#tdRecv input:checked")].map(c => c.value)
    const msg = el.querySelector("#tdMsg")
    if (!give.length || !recv.length) { msg.className = "msg-err"; msg.textContent = "Elige al menos un Pokemon de cada lado"; return }
    try { await rpc("request_trade", { p_team_a: myTeam().id, p_team_b: team(+sel.value).id, p_give: give, p_receive: recv }); m.close(); toast("Propuesta enviada."); location.reload() }
    catch (e) { msg.className = "msg-err"; msg.textContent = e.message }
  }
}

function minePage() {
  document.getElementById("page-mi-equipo").innerHTML = `<section class="block"><div class="wrap login-box card-a">
    <h3>Mi equipo</h3><p>${P.USER ? "Tu cuenta aun no esta ligada a un equipo en esta temporada. Pidele al admin que te asigne." : "Entra con tu cuenta de trainer para ver tu panel, reportar series y pedir fichajes."}</p>
    <div class="acts">${P.USER ? "" : `<a class="btn" href="#login">Entrar</a>`}</div></div></section>`
}

// ---------------- Temporadas (archivo) ----------------
async function seasonsPage() {
  const el = document.getElementById("page-temporadas")
  const ids = P.SEASONS.map(s => s.champion_team_id).filter(Boolean)
  const { data: champs } = ids.length ? await supabase.from("teams").select("id,name,logo").in("id", ids) : { data: [] }
  const list = P.SEASONS.filter(s => s.status !== "setup" || s.is_active || can("season.manage"))
  el.innerHTML = `<section class="t-hero"><div class="wrap"><div class="label">Historia de la liga</div><h1 style="font-family:var(--f-display);font-weight:900;text-transform:uppercase;font-size:clamp(2.6rem,7vw,5rem);line-height:.9;margin:.2em 0">Temporadas</h1>
    <p style="color:var(--mute);max-width:620px">Cada temporada guarda sus standings, series, rosters, draft y playoffs. Elige una para verla tal como quedo.</p></div></section>
    <div class="wrap s-body"><div class="ss-grid">${list.map(s => {
      const ch = champs?.find(c => c.id === s.champion_team_id)
      return `<a class="ss-card ${s.id === P.SEASON.id ? "cur" : ""}" href="${s.is_active ? "/" : "/?t=" + s.number}#home">
        <span class="label">${esc(STATUS[s.status] || "")}${s.is_active ? " · actual" : ""}</span>
        <span class="num">T${s.number}</span><strong>${esc(s.subtitle || s.name || "")}</strong>
        <span style="color:var(--mute)">${ch ? "🏆 " + esc(ch.name) : s.is_active ? "En juego" : "Sin campeon registrado"}</span></a>`
    }).join("")}
    <div class="ss-card" style="--c:#555"><span class="label">Antes de la web</span><span class="num">T1–T3</span><strong>Temporadas 1 a 3</strong><span style="color:var(--mute)">Campeones en el H.O.F.</span></div>
    </div></div>`
}

// ---------------- Sala del draft (sin recargar) ----------------
const DR_TYPES = { normal: ["Normal", "#A8A77A"], fire: ["Fuego", "#EE8130"], water: ["Agua", "#6390F0"], electric: ["Electrico", "#F7D02C"], grass: ["Planta", "#7AC74C"], ice: ["Hielo", "#96D9D6"], fighting: ["Lucha", "#D04A44"], poison: ["Veneno", "#B159AF"], ground: ["Tierra", "#E2BF65"], flying: ["Volador", "#A98FF3"], psychic: ["Psiquico", "#F95587"], bug: ["Bicho", "#A6B91A"], rock: ["Roca", "#B6A136"], ghost: ["Fantasma", "#8C6DB8"], dragon: ["Dragon", "#8A5CFF"], dark: ["Siniestro", "#9A7C68"], steel: ["Acero", "#B7B7CE"], fairy: ["Hada", "#E39BC0"] }
const DR_ICON = t => `https://raw.githubusercontent.com/partywhale/pokemon-type-icons/fcbe6978c61c359680bc07636c3f9bdc0f346b43/icons/${t}.svg`
const DR = { ds: null, picks: [], q: "", types: [], dup: false, open: false, busy: false, fired: false }
const typesOfMon = n => String(P.TYPES?.[n] || (P.POOL.find(p => p[0] === n) || [])[2] || "").toLowerCase().split("/").map(x => x.trim()).filter(Boolean)
function setDraftDot(on) {
  DR.live = !!on
  document.querySelectorAll('a[data-page="draft"]').forEach(a => a.classList.toggle("live", !!on))
  const more = document.querySelector(".nav-more"); if (more) more.classList.toggle("live", !!on && !!more.querySelector('a[data-page="draft"]'))
  document.getElementById("navToggle")?.classList.toggle("live", !!on)
}
// el navbar se reacomoda al cambiar el tamaño: volver a marcar el punto
window.addEventListener("resize", () => { clearTimeout(setDraftDot.t); setDraftDot.t = setTimeout(() => setDraftDot(DR.live), 300) })

async function draftFetch() {
  const [dsQ, pkQ] = await Promise.all([
    supabase.from("draft_state").select("*").eq("season_id", P.SEASON.id).maybeSingle(),
    supabase.from("draft_picks").select("team_id,round,pick_number,points_paid,is_copy,pokemon:pokemon_id(name)").eq("season_id", P.SEASON.id).order("pick_number")
  ])
  DR.ds = dsQ.data || null; DR.picks = pkQ.data || []
  const me = myTeam()
  if (me && !DR.qDirty) {
    const { data } = await supabase.from("draft_queue").select("pos,pokemon:pokemon_id(name)").eq("season_id", P.SEASON.id).eq("team_id", me.id).order("pos")
    DR.queue = (data || []).map(r => r.pokemon?.name).filter(Boolean)
  }
}
// ---------- Trades: orden de waivers y free agency por columnas de puntos ----------

// solicitudes propias pendientes (FA y trades): se pueden retirar mientras el comisionado no las apruebe
function myPendingHTML() {
  const me = myTeam(); if (!me || P.IS_ARCHIVE) return ""
  const tn = id => P.TEAMS.find(t => t.id === id)?.n || "?"
  const list = (P.TX || []).filter(t => t.team_a === me.id && ((t.type === "free_agent" && t.status === "pending_admin") || (t.type === "trade" && ["pending_player", "pending_admin"].includes(t.status))))
  if (!list.length) return ""
  return `<div class="sec-head"><div><div class="label">${list.length} ${list.length === 1 ? "solicitud pendiente" : "solicitudes pendientes"}</div><h2>Tus <em>solicitudes</em></h2></div></div>
    <div class="my-req">${list.map(t => {
      const fa = t.type === "free_agent", give = (t.give || []), recv = (t.receive || [])
      const what = fa ? (recv.length ? `Fichar ${esc(recv.join(", "))}` : `Soltar ${esc(give.join(", "))}`) : `Trade con ${esc(tn(t.team_b))}`
      const can = (fa && t.status === "pending_admin") || (!fa && t.status === "pending_player")
      return `<div class="mr-it"><div class="mr-tx"><b>${what}</b><span>${fa ? (recv.length && give.length ? `Sueltas: ${esc(give.join(", "))}` : recv.length ? "Sin soltar a nadie" : "Sin fichar a nadie") : `Das: ${esc(give.join(", ") || "—")} · Recibes: ${esc(recv.join(", ") || "—")}`}</span>
        ${t.card_id ? `<span class="mr-card">🃏 Con ${esc(cardDef(t.card_id)?.name || t.card_id)}</span>` : ""}<small>${t.status === "pending_player" ? "Espera al otro trainer" : "Espera al comisionado"}${t.created_at ? ` · ${esc(new Date(t.created_at).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }))}` : ""}</small></div>
        ${can ? `<button type="button" class="btn ghost sm" data-undo="${t.id}">↶ Echar para atrás</button>` : `<span class="pill">Ya la aceptó el otro trainer</span>`}</div>`
    }).join("")}</div>`
}
async function undoRequest(id) {
  const t = (P.TX || []).find(x => x.id === id); if (!t) return
  const fa = t.type === "free_agent"
  const what = fa ? ((t.receive || []).length ? `fichar a ${(t.receive || []).join(", ")}` : `soltar a ${(t.give || []).join(", ")}`) : "este trade"
  if (!confirm(`¿Echar para atrás tu solicitud para ${what}?\n\nSe cancela y el comisionado ya no la verá.${t.card_id ? `\n\nLa carta ${cardDef(t.card_id)?.name || ""} regresa a tu mano.` : ""}`)) return
  try {
    await rpc("cancel_trade", { p_transaction_id: id })
    t.status = "cancelled"; toast(t.card_id ? "Solicitud cancelada. La carta regresó a tu mano." : "Solicitud cancelada.")
    try { renderEmporio() } catch (e) { }
    renderMyPending(); document.querySelectorAll(`#mineLive [data-req="${id}"]`).forEach(el => el.remove())
  } catch (e) { toast(e.message) }
}
function renderMyPending() {
  const box = document.getElementById("trMine"); if (!box) return
  const h = myPendingHTML(); box.hidden = !h; box.innerHTML = h
}
document.addEventListener("click", e => { const b = e.target.closest("[data-undo]"); if (b) { e.preventDefault(); undoRequest(b.dataset.undo) } })
function renderWaivers() {
  renderMyPending()
  const left = document.querySelector("#page-trades .tr-left") || document.getElementById("trMine")?.parentElement
  if (left && noMoves() && !left.querySelector(".tr-chaos")) { const b = document.createElement("div"); b.className = "tr-chaos"; b.innerHTML = `<b>⚠ Sin cambios · Jornada ${P.WEEK_NOW}</b><span>${NO_MOVES_MSG}</span>`; left.prepend(b) }
  const slot = document.getElementById("trNewSlot")
  if (slot) slot.innerHTML = P.ME >= 0 && !P.IS_ARCHIVE && myTeam() ? `<button type="button" class="btn sm" id="trNew">⇄ Proponer trade</button>` : ""
  const tb = document.getElementById("trNew"); if (tb) tb.onclick = () => openTrade()
  const box = document.getElementById("wvList"); if (!box) return
  const R = P.RULES, IDX = {}; P.TEAMS.forEach((t, i) => { IDX[t.id] = i })
  const rows = (P.WAIVERS || []).filter(w => IDX[w.team_id] != null).sort((a, b) => a.position - b.position)
  const grace = R.fa_grace_until && new Date() <= new Date(R.fa_grace_until)
  document.getElementById("wvCount").textContent = `${rows.length} equipos`
  document.getElementById("wvNote").innerHTML = `El primero de la lista tiene prioridad cuando dos equipos piden al mismo Pokémon. Quien ficha baja al final (salvo con la carta Fichaje sin castigo).`
    + (grace ? ` <b>Periodo de gracia:</b> hasta el ${new Date(R.fa_grace_until).toLocaleString("es-MX", { timeZone: "America/Mexico_City", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })} los cambios con FA no cuentan.` : "")
  box.innerHTML = rows.length ? rows.map((w, i) => { const t = P.TEAMS[IDX[w.team_id]], mine = IDX[w.team_id] === P.ME
    return `<li class="${mine ? "mine" : ""}"><span class="wv-n num">${i + 1}</span><a href="#team-${t.n.toLowerCase().replace(/\s+/g, "-")}"><b>#${esc(t.ab)}</b><span>${esc(t.n)}</span></a><span class="wv-fa num" title="Movimientos de FA usados">${w.fa_used || 0}/${R.max_fa ?? 10}</span></li>` }).join("")
    : `<li class="empty">El orden de waivers se arma al terminar el draft.</li>`
}
// soltar un Pokémon sin fichar a nadie: pide confirmar 2 veces y lo aprueba el comisionado; nunca gasta FA
async function releaseMon(name) {
  const me = myTeam(); if (!me) return
  const pend = (P.TX || []).some(x => x.type === "free_agent" && x.status === "pending_admin" && x.team_a === me.id && (x.give || []).includes(name))
  if (pend) return toast(`Ya tienes una solicitud pendiente para soltar a ${name}.`)
  if (noMoves()) return toast(NO_MOVES_MSG)
  const ti = P.TEAMS.findIndex(t => t.id === me.id), row = (P.PROFILES[ti]?.[5] || []).find(r => r[0] === name), shiny = !!row?.[10]
  if (!confirm(`¿Soltar a ${name}?\n\nQueda libre para cualquier equipo. No gasta ninguno de tus cambios con FA ni mueve tu lugar en waivers. El comisionado lo tiene que aprobar.`)) return
  if (!confirm(`Confirma otra vez: ¿seguro que quieres soltar a ${name}?${shiny ? "\n\nEs tu repetido (shiny): después tendrás que esperar una semana entera para agarrar otro repetido." : ""}\n\nUna vez aprobado no se puede deshacer.`)) return
  try { await rpc("request_free_agent", { p_team_id: me.id, p_give: [name], p_receive: [] }); toast(`Solicitud enviada: el comisionado la tiene que aprobar para soltar a ${name}.`); afterFA() }
  catch (e) { toast(e.message || String(e)) }
}
document.addEventListener("click", e => { const b = e.target.closest("[data-release]"); if (b) { e.preventDefault(); releaseMon(b.dataset.release) } })
// free agency: buscador + pestañas por puntos (sin scroll horizontal)
const FA = { free: [], tab: null, q: "" }
const sURL = n => (P.sprUrl ? P.sprUrl(n) : P.SPRITE[n]) || ""
const faNorm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
function faItem(f, showPts) {
  return `<button type="button" class="fa-it${f.copy ? " shiny" : ""}" data-fa="${esc(f.n)}" title="Solicitar a ${esc(f.n)}${f.copy ? ` (copia shiny: ${f.cost} pts)` : ""}">${sURL(f.n) ? `<img class="boxi" src="${sURL(f.n)}" alt="" loading="lazy">` : ""}<span>${esc(f.n)}</span>${f.copy ? `<i class="shiny-star" title="Queda la copia shiny: cuesta ${f.cost} pts">✦</i>` : ""}${showPts ? `<small class="num">${f.pts}</small>` : ""}</button>`
}
function renderFAList() {
  const box = document.getElementById("drFa"); if (!box) return
  const tabs = box.querySelector(".fa-tabs"), list = box.querySelector(".fa-list"), free = FA.free
  const tiers = [...new Set(free.map(f => f.pts))].sort((a, b) => b - a)
  if (FA.tab == null || (FA.tab !== "all" && !tiers.includes(FA.tab))) FA.tab = tiers[0] ?? "all"
  const q = faNorm(FA.q.trim())
  tabs.innerHTML = tiers.map(t => `<button type="button" role="tab" data-fat="${t}" aria-selected="${!q && FA.tab === t}"><b class="num">${t}</b><small>pts · ${free.filter(f => f.pts === t).length}</small></button>`).join("")
    + (tiers.length ? `<button type="button" role="tab" data-fat="all" aria-selected="${!q && FA.tab === "all"}"><b>Todos</b><small>${free.length}</small></button>` : "")
  tabs.classList.toggle("dim", !!q)
  let items = q ? free.filter(f => faNorm(f.n).includes(q)) : FA.tab === "all" ? free : free.filter(f => f.pts === FA.tab)
  items = items.slice().sort((a, b) => b.pts - a.pts || a.n.localeCompare(b.n))
  list.innerHTML = !free.length ? `<p class="hint">No hay Pokémon libres que te alcancen.</p>`
    : items.length ? items.map(f => faItem(f, !!q || FA.tab === "all")).join("") : `<p class="hint">Ningún Pokémon libre coincide con “${esc(FA.q.trim())}”.</p>`
}
function renderFA(free) {
  const box = document.getElementById("drFa"); if (!box) return
  FA.free = free || []
  if (!box.querySelector(".fa-list")) {
    box.innerHTML = `<div class="fa-bar"><label class="fa-search"><span class="sr-only">Buscar Pokémon libre</span><input type="search" id="faQ" placeholder="Buscar Pokémon libre…" autocomplete="off"></label><div class="fa-tabs" role="tablist" aria-label="Puntos"></div></div><div class="fa-list"></div>`
    const inp = box.querySelector("#faQ"); inp.value = FA.q
    inp.addEventListener("input", () => { FA.q = inp.value; renderFAList() })
    box.querySelector(".fa-tabs").addEventListener("click", e => { const b = e.target.closest("[data-fat]"); if (!b) return; FA.q = ""; inp.value = ""; FA.tab = b.dataset.fat === "all" ? "all" : +b.dataset.fat; renderFAList() })
  }
  renderFAList()
}
// lista de preselección: si se te acaba el tiempo, el autopick toma el primero que siga disponible
let qSaveT = null
function queueSave() {
  DR.qDirty = true; clearTimeout(qSaveT)
  qSaveT = setTimeout(async () => {
    try { await rpc("set_draft_queue", { p_ids: (DR.queue || []).map(n => P.MON_ID[n]).filter(Boolean) }) } catch (e) { toast(e.message) }
    DR.qDirty = false
  }, 500)
  draftList()
}
function queueToggle(n) { const q = DR.queue || (DR.queue = []); const i = q.indexOf(n); if (i >= 0) q.splice(i, 1); else { if (q.length >= 40) return toast("Máximo 40 en tu lista."); q.push(n) } queueSave() }
function draftSyncBoard() {
  const IDX = {}; P.TEAMS.forEach((t, i) => { IDX[t.id] = i })
  const rounds = Math.max(draftSlots() || 0, ...DR.picks.map(p => p.round || 0))
  const R = P.DRAFT_ROUNDS; R.length = 0
  if (P.DRAFT_ORDER.length) for (let ri = 0; ri < rounds; ri++) R.push(P.DRAFT_ORDER.map(ti => DR.picks.find(p => p.round === ri + 1 && IDX[p.team_id] === ti)?.pokemon?.name || null))
  const SH = P.DRAFT_SHINY || (P.DRAFT_SHINY = {}); Object.keys(SH).forEach(k => delete SH[k])
  DR.picks.forEach(p => { if (p.is_copy && IDX[p.team_id] != null) SH[p.round + "|" + IDX[p.team_id]] = true })
  try { P.hooks.renderDraft?.() } catch (e) { console.warn(e) }
  draftBoard()
}
// tablero: equipos arriba (columnas) y rondas como filas
function draftBoard() {
  const el = document.getElementById("drBoard"); if (!el || !P.DRAFT_ORDER.length) return
  const H = P.hooks || {}, N = P.DRAFT_ORDER.length, R = P.DRAFT_ROUNDS, ds = DR.ds
  const live = !!(ds && ds.is_active && !ds.is_finished)
  const pickNo = (ri, ci) => ri % 2 === 0 ? ci + 1 : N - ci
  const paid = {}; DR.picks.forEach(p => { paid[p.round + "|" + p.team_id] = p.points_paid })
  const sx = el.scrollLeft, sy = el.scrollTop
  const sprite = (n, shiny) => sURL(n) ? `<img class="db-spr boxi${shiny ? " shiny" : ""}" src="${sURL(n)}" alt="" loading="lazy">` : ((shiny ? H.sprShiny : H.spr)?.(n, "db-spr") || "")
  el.innerHTML = `<table class="db dbt"><thead><tr><th class="rc" scope="col">R</th>${P.DRAFT_ORDER.map((ti, ci) => { const T = P.TEAMS[ti]
      const cur = live && ds.current_team_id === T.id
      return `<th scope="col" class="${ti === P.ME ? "mine" : ""} ${cur ? "cur" : ""}" style="--c:${P.CONF[T.c]?.v || "var(--volt)"}"><a href="#team-${slugT(T)}">${window.__crest ? window.__crest(T) : ""}<span>${esc(T.ab)}</span></a></th>` }).join("")}</tr></thead>
    <tbody>${R.map((row, ri) => `<tr class="${live && ds.current_round === ri + 1 ? "cur-r" : ""}"><th class="rc" scope="row">${ri + 1}</th>${P.DRAFT_ORDER.map((ti, ci) => {
      const n = row[ci], T = P.TEAMS[ti], shiny = (P.DRAFT_SHINY || {})[(ri + 1) + "|" + ti], k = `${ri + 1}.${pickNo(ri, ci)}`
      const now = live && !n && ds.current_round === ri + 1 && ds.current_team_id === T.id
      return `<td class="${ti === P.ME ? "mine" : ""} ${now ? "now" : ""} ${n && DR.flash === (ri + 1) + "|" + T.id ? "flash" : ""}" style="--c:${P.CONF[T.c]?.v || "var(--volt)"}" title="${n ? esc(`${n} · ${T.n} · pick ${k}`) : `Pick ${k}`}"><div>${n
        ? `<span class="pn">${k}</span>${sprite(n, shiny)}<small>${paid[(ri + 1) + "|" + T.id] ?? P.POINTS[n] ?? "?"}${shiny ? '<i class="shiny-star">✦</i>' : ""}</small>`
        : `<span class="pn">${k}</span><em>${now ? "…" : ""}</em>`}</div></td>` }).join("")}</tr>`).join("")}</tbody></table>`
  el.scrollLeft = sx; el.scrollTop = sy
  draftFit()
  if (live && el.scrollWidth > el.clientWidth + 4 && DR.centered !== ds.current_pick) {
    DR.centered = ds.current_pick
    const th = el.querySelector("thead th.cur"); if (th) el.scrollLeft = Math.max(0, th.offsetLeft - el.clientWidth / 2 + th.offsetWidth / 2)
  }
}
function draftCalc() {
  const ds = DR.ds, takenN = {}
  DR.picks.forEach(p => { const n = p.pokemon?.name; takenN[n] = (takenN[n] || 0) + 1 })
  const cur = ds ? P.TEAMS.find(t => t.id === ds.current_team_id) : null
  const live = !!(ds && ds.is_active && !ds.is_finished)
  const myTurn = live && !ds.is_paused && cur && ((cur.id === myTeam()?.id && can("team.play")) || can("draft.manage"))
  const curPicks = DR.picks.filter(p => p.team_id === ds?.current_team_id)
  const used = curPicks.reduce((s, p) => s + (p.points_paid ?? P.POINTS[p.pokemon?.name] ?? 0), 0)
  const left = P.RULES.max_points - used
  const costOf = n => (P.POINTS[n] ?? 0) + (P.COPIES[n]?.surcharge || 0) * (takenN[n] || 0)
  const myCopies = curPicks.filter(p => p.is_copy).length, cap = P.RULES.max_copies_per_team
  const names = curPicks.map(p => p.pokemon?.name)
  const blocked = n => names.includes(n) || ((takenN[n] || 0) > 0 && cap != null && myCopies >= cap) || costOf(n) > left
  const free = P.POOL.filter(p => (takenN[p[0]] || 0) < (P.COPIES[p[0]]?.max || 1))
  const me = myTeam(), myPicks = me ? DR.picks.filter(p => p.team_id === me.id) : []
  const myUsed = myPicks.reduce((s, p) => s + (p.points_paid ?? P.POINTS[p.pokemon?.name] ?? 0), 0)
  return { ds, cur, live, myTurn, used, left, costOf, blocked, free, takenN, nPicks: names.length, me, myLeft: P.RULES.max_points - myUsed, myN: myPicks.length }
}
function draftRoomBar(c) {
  const box = document.getElementById("drRoom"); if (!box) return
  const ds = c.ds
  if (!ds || (!ds.is_active && !ds.is_finished)) { box.innerHTML = `<div class="dr-room dr-bar"><div><div class="label">Draft</div><h3>El draft aún no empieza</h3><span class="hint">${esc(P.NEXT_EVENT?.label || "")} · Mientras, revisa los Pokémon disponibles abajo.</span></div></div>`; return }
  if (ds.is_finished) { box.innerHTML = `<div class="dr-room dr-bar"><div><div class="label">Draft</div><h3>Draft terminado</h3></div><button type="button" class="btn ghost sm" data-sharek="draft">⤴ Compartir mi draft</button></div>`; return }
  box.innerHTML = `<div class="dr-room dr-bar ${c.myTurn ? "my-turn" : ""}"><div class="now">${c.cur ? window.__crest(c.cur) : ""}<div><div class="label">Ronda ${ds.current_round} · Pick #${ds.current_pick}${ds.is_paused ? " · PAUSADO" : ""}</div>
      <h3>${c.myTurn && c.cur?.id === myTeam()?.id ? "¡Es tu turno!" : `Turno de ${esc(c.cur?.n || "?")}`}</h3>
      <span class="hint">${c.used}/${P.RULES.max_points} pts usados · ${c.nPicks}/${draftSlots()} Pokémon${c.me && c.cur?.id !== c.me.id ? ` · a ti te quedan ${c.myLeft} pts` : ""}</span></div>
      <div class="timer" id="drTimer">--</div></div>
</div>`
}
function draftSheet(c) {
  const page = document.getElementById("page-draft"); if (!page) return
  let sh = document.getElementById("drSheet")
  if (c.ds?.is_finished) { sh?.remove(); page.classList.remove("has-sheet"); return }
  if (!sh) {
    sh = document.createElement("div"); sh.id = "drSheet"; sh.className = "dr-sheet"
    sh.innerHTML = `<div class="dr-sheet-h"><button type="button" class="dr-sheet-t" id="drSheetT" aria-expanded="false"><span class="grab" aria-hidden="true"></span><b><span class="dr-full">Pokémon </span>disponibles</b><span class="num" id="drSheetN"></span><small id="drSheetSt"></small><i aria-hidden="true">▲</i></button>
      <span class="dr-left" id="drLeft" hidden></span><span class="dr-sh-timer num" id="drTimer2"></span><button type="button" class="btn ghost sm" id="drPass" hidden>Pasar turno</button></div>
      <div class="dr-sheet-b"><div class="dr-filt"><input class="inp" id="drQ" placeholder="Buscar por nombre…" autocomplete="off">
        <div class="dr-types" id="drTypes">${Object.keys(DR_TYPES).map(t => `<button type="button" data-dty="${t}" title="${DR_TYPES[t][0]}" aria-label="${DR_TYPES[t][0]}" style="--c:${DR_TYPES[t][1]}"><img src="${DR_ICON(t)}" alt="" loading="lazy"></button>`).join("")}<button type="button" class="dr-tclear" data-dty="" title="Quitar tipos">✕</button></div>
        <button type="button" class="dr-dup" id="drDup" aria-pressed="false" title="Ver solo los Pokémon que ya tiene otro equipo y se pueden duplicar (shiny, cuestan más)">✦ Duplicados</button></div>
        <div class="dr-queue" id="drQueue"></div>
        <div class="dr-tycount" id="drTyCount" aria-live="polite"></div>
        <div class="pick-list" id="drList"></div></div>`
    page.appendChild(sh); page.classList.add("has-sheet")
    sh.querySelector("#drSheetT").onclick = () => { DR.open = !DR.open; sh.classList.toggle("open", DR.open); sh.querySelector("#drSheetT").setAttribute("aria-expanded", DR.open) }
    sh.querySelector("#drQ").oninput = e => { DR.q = e.target.value; draftList() }
    sh.querySelector("#drDup").onclick = e => { DR.dup = !DR.dup; e.currentTarget.setAttribute("aria-pressed", DR.dup); draftList() }
    sh.querySelector("#drTypes").onclick = e => { const b = e.target.closest("[data-dty]"); if (!b || b.disabled) return; const t = b.dataset.dty
      DR.types = !t ? [] : DR.types.includes(t) ? DR.types.filter(x => x !== t) : DR.types.length < 2 ? [...DR.types, t] : DR.types; draftList() }
    sh.querySelector("#drList").onclick = e => { const s = e.target.closest("[data-q]"); if (s) { e.stopPropagation(); return queueToggle(s.dataset.q) } const b = e.target.closest("[data-pk]"); if (b && !b.disabled) draftPick(b.dataset.pk) }
    sh.querySelector("#drQueue").onclick = e => { const b = e.target.closest("[data-qx],[data-qup]"); if (!b) return; const q = DR.queue || []
      if (b.dataset.qx != null) q.splice(+b.dataset.qx, 1); else { const i = +b.dataset.qup; if (i > 0) [q[i - 1], q[i]] = [q[i], q[i - 1]] }
      queueSave() }
  }
  DR.calc = c; draftList()
}
function draftList() {
  const sh = document.getElementById("drSheet"), c = DR.calc; if (!sh || !c) return
  sh.querySelectorAll("#drTypes [data-dty]").forEach(b => { const t = b.dataset.dty; if (!t) { b.style.visibility = DR.types.length ? "visible" : "hidden"; return }
    const on = DR.types.includes(t); b.setAttribute("aria-pressed", on); b.disabled = !on && DR.types.length >= 2 })
  const q = DR.q.trim().toLowerCase()
  const pool = c.free.filter(p => DR.dup ? (c.takenN[p[0]] || 0) > 0 : !(c.takenN[p[0]] || 0))
  const list = pool.filter(p => (!q || p[0].toLowerCase().includes(q)) && DR.types.every(t => typesOfMon(p[0]).includes(t)))
    .sort((a, b) => c.costOf(b[0]) - c.costOf(a[0]) || a[0].localeCompare(b[0]))
  sh.querySelector("#drSheetN").textContent = `${list.length}${list.length !== pool.length ? ` de ${pool.length}` : ""}${DR.dup ? " duplicables" : ""}`
  sh.querySelector("#drSheetSt").textContent = !c.live ? "Solo vista" : `R${c.ds.current_round} · Pick #${c.ds.current_pick} · ` + (c.myTurn ? `Tu turno · te quedan ${c.left} pts` : c.ds.is_paused ? "Draft en pausa" : `Turno de ${c.cur?.n || "?"}`)
  const pass = sh.querySelector("#drPass"); if (pass) pass.hidden = !(c.myTurn && c.cur?.id === myTeam()?.id)
  sh.querySelector("#drTimer2").hidden = !c.live
  const lf = sh.querySelector("#drLeft"); lf.hidden = !c.me
  if (c.me) lf.innerHTML = `<small>Te quedan</small><b class="num">${c.myLeft}</b><small>pts · ${c.myN}/${draftSlots()}</small>`
  // contador de tipos del equipo propio (o del que está en turno si eres staff sin equipo)
  const tyTeam = myTeam()?.id || c.ds?.current_team_id, mine = DR.picks.filter(p => p.team_id === tyTeam).map(p => p.pokemon?.name).filter(Boolean)
  const cnt = {}; mine.forEach(n => typesOfMon(n).forEach(t => { cnt[t] = (cnt[t] || 0) + 1 }))
  const tyBox = sh.querySelector("#drTyCount")
  tyBox.innerHTML = `<span class="lab">${myTeam() ? "Tus tipos" : "Tipos del equipo en turno"} · ${mine.length} Pokémon</span>` + Object.keys(DR_TYPES).map(t => `<span class="tc ${cnt[t] ? "on" : ""}" style="--c:${DR_TYPES[t][1]}" title="${DR_TYPES[t][0]}: ${cnt[t] || 0}"><img src="${DR_ICON(t)}" alt="${DR_TYPES[t][0]}"><b>${cnt[t] || 0}</b></span>`).join("")
  sh.classList.toggle("turn", !!c.myTurn)
  const qBox = sh.querySelector("#drQueue"), Q = DR.queue || []
  qBox.hidden = !c.me
  if (c.me) {
    const ok = n => (c.takenN[n] || 0) < (P.COPIES[n]?.max || 1) && !DR.picks.some(p => p.team_id === c.me.id && p.pokemon?.name === n) && c.costOf(n) <= c.myLeft
    const firstOk = Q.findIndex(ok)
    qBox.innerHTML = `<div class="dq-h"><span class="lab">Tu lista de preselección</span><span class="hint">${Q.length ? (firstOk >= 0 ? `Si se te acaba el tiempo se elige <b>${esc(Q[firstOk])}</b>.` : "Ninguno de tu lista sigue disponible: el autopick elegirá el más caro que te alcance.") : "Toca ☆ en un Pokémon para agregarlo. Si se te acaba el tiempo, se elige el primero de tu lista que siga disponible."}</span></div>`
      + (Q.length ? `<div class="dq-l">${Q.map((n, i) => `<span class="dq ${ok(n) ? "" : "off"} ${i === firstOk ? "next" : ""}"><b>${i + 1}</b>${sURL(n) ? `<img class="boxi" src="${sURL(n)}" alt="">` : ""}<span>${esc(n)}</span>${i ? `<button type="button" data-qup="${i}" aria-label="Subir a ${esc(n)}">↑</button>` : ""}<button type="button" data-qx="${i}" aria-label="Quitar a ${esc(n)}">×</button></span>`).join("")}</div>` : "")
  }
  const sprite = p => sURL(p[0]) ? `<img class="boxi" src="${sURL(p[0])}" alt="" loading="lazy">` : ""
  const inQ = new Set(DR.queue || [])
  sh.querySelector("#drList").innerHTML = list.map(p => { const n = p[0], copy = (c.takenN[n] || 0) > 0, off = !c.myTurn || c.blocked(n), q = inQ.has(n)
    return `<div class="pk-it"><button type="button" data-pk="${esc(n)}" ${off ? "disabled" : ""} class="${copy ? "is-shiny" : ""} ${!c.myTurn ? "view" : ""}" title="${copy ? "Sería una copia shiny" : ""}">${sprite(p)}<span>${esc(n)}<br><small>${c.costOf(n)} pts${copy ? " · ✦ shiny" : ""}</small>
      <span class="dr-ty">${typesOfMon(n).map(t => DR_TYPES[t] ? `<img src="${DR_ICON(t)}" alt="${DR_TYPES[t][0]}" title="${DR_TYPES[t][0]}">` : "").join("")}</span></span></button>${c.me ? `<button type="button" class="pq ${q ? "on" : ""}" data-q="${esc(n)}" aria-pressed="${q}" title="${q ? "Quitar de tu lista" : "Agregar a tu lista de preselección"}">${q ? "★" : "☆"}</button>` : ""}</div>` }).join("") || `<p class="hint" style="padding:12px">${DR.dup ? "Todavía no hay Pokémon que se puedan duplicar con esos filtros." : "No hay Pokémon con esos filtros."}</p>`
}
async function draftPick(n) {
  const c = DR.calc; if (!c?.myTurn || DR.busy) return
  if (!confirm(`¿Elegir a ${n} por ${c.costOf(n)} pts?`)) return
  DR.busy = true
  try { await rpc("make_draft_pick", { p_team_id: c.cur.id, p_pokemon_id: P.MON_ID[n] }); toast(`Elegiste a ${n}.`); await draftRefresh() }
  catch (err) { toast(err.message) } finally { DR.busy = false }
}
// sonido de pick (Web Audio, sin archivos): un acorde corto; mas brillante si es tu pick
let AC = null
const audio = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume() } catch (e) { } return AC }
addEventListener("pointerdown", () => audio(), { once: true })
function pickSound(mine) {
  const ac = audio(); if (!ac || ac.state !== "running") return
  const t0 = ac.currentTime, out = ac.createGain(); out.gain.value = .22; out.connect(ac.destination)
  const notes = mine ? [659.25, 830.61, 987.77, 1318.5] : [523.25, 659.25, 783.99]
  notes.forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), t = t0 + i * .07
    o.type = i === notes.length - 1 ? "triangle" : "square"; o.frequency.setValueAtTime(f, t)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + .38)
    o.connect(g); g.connect(out); o.start(t); o.stop(t + .4)
  })
}
async function draftRefresh() {
  const before = DR.loaded ? DR.picks.length : null
  await draftFetch()
  DR.loaded = true
  if (before != null && DR.picks.length > before) {
    const last = DR.picks[DR.picks.length - 1]
    pickSound(last && last.team_id === myTeam()?.id)
    DR.flash = last ? last.round + "|" + last.team_id : null
  }
  const c = draftCalc()
  setDraftDot(c.live)
  if (P.IS_ARCHIVE) return
  DR.fired = false
  document.getElementById("page-draft")?.classList.toggle("draft-live", c.live)
  draftSyncBoard(); draftRoomBar(c); draftSheet(c); draftFit()
}
// en vivo el tablero ocupa la pantalla: alto = ventana - navbar - pestaña inferior
function draftFit() {
  const page = document.getElementById("page-draft"), w = document.getElementById("drBoard"); if (!page || !w) return
  if (!page.classList.contains("draft-live") || page.hidden) { w.style.height = ""; w.style.removeProperty("--rowh"); return }
  const top = Math.max(0, w.getBoundingClientRect().top)
  const h = Math.max(240, innerHeight - top - 60); w.style.height = h + "px"
  const head = w.querySelector("thead")?.offsetHeight || 60, rows = w.querySelectorAll("tbody tr").length || P.DRAFT_ROUNDS.length || 1
  w.style.setProperty("--rowh", Math.max(26, Math.floor((h - head - 2 - rows) / rows)) + "px")
}
addEventListener("resize", () => draftFit()); addEventListener("hashchange", () => setTimeout(draftFit, 50))
let draftT = null
const draftSoon = () => { clearTimeout(draftT); draftT = setTimeout(() => draftRefresh().catch(e => console.warn(e)), 250) }
async function draftRoom() {
  const page = document.getElementById("page-draft"); if (!page) return
  if (!P.IS_ARCHIVE) {
    const host = page.querySelector(".s-body") || page
    if (!document.getElementById("drRoom")) { const box = document.createElement("section"); box.id = "drRoom"; host.prepend(box) }
    page.addEventListener("click", async e => {
      if (!e.target.closest("#drPass")) return
      const c = DR.calc; if (!c?.cur) return
      try { await rpc("pass_draft_pick", { p_team_id: c.cur.id }); await draftRefresh() } catch (err) { toast(err.message) }
    })
  }
  await draftRefresh()
  if (P.IS_ARCHIVE) return
  clearInterval(draftRoom.t)
  draftRoom.t = setInterval(async () => {
    const ds = DR.ds, el = document.getElementById("drTimer"); if (!ds || !ds.is_active || ds.is_finished) return
    const secs = P.RULES.draft_pick_seconds || 30
    const left = Math.max(0, secs - Math.floor((Date.now() - new Date(ds.turn_started_at)) / 1000))
    for (const t of [el, document.getElementById("drTimer2")]) if (t) { t.textContent = ds.is_paused ? "II" : left + "s"; t.classList.toggle("low", !ds.is_paused && left <= 10) }
    if (DR.fired && (DR.firedPick !== ds.current_pick || Date.now() - DR.firedAt > 4000)) DR.fired = false
    if (left === 0 && !ds.is_paused && !DR.fired) { DR.fired = true; DR.firedPick = ds.current_pick; DR.firedAt = Date.now(); try { await rpc("force_auto_pick", { p_pick: ds.current_pick }) } catch (e) { } draftSoon() }
  }, 1000)
  // tiempo real: cualquier pick o cambio de estado actualiza en su lugar
  if (!draftRoom.ch) draftRoom.ch = supabase.channel("draft-s" + P.SEASON.number)
    .on("postgres_changes", { event: "*", schema: "public", table: "draft_state", filter: `season_id=eq.${P.SEASON.id}` }, draftSoon)
    .on("postgres_changes", { event: "*", schema: "public", table: "draft_picks", filter: `season_id=eq.${P.SEASON.id}` }, draftSoon).subscribe()
}

// ---------------- Mi equipo: tarjetas de la semana ----------------
function nextSeries() {
  const mine = P.PENDING.filter(p => p.a === P.ME || p.b === P.ME).sort((x, y) => x.w - y.w)[0]
  if (!mine) return P.PENDING.length || P.RAW_MATCHES.length
    ? `<h3>Sin series pendientes</h3><p>Ya jugaste todas tus series programadas.</p>`
    : `<h3>Calendario por publicar</h3><p>Cuando el admin publique el calendario, aqui aparecen tu rival y la semana.</p>`
  const o = team(mine.a === P.ME ? mine.b : mine.a)
  return `<h3>Semana ${mine.w} vs ${esc(o.n)}</h3><p>${mine.reported ? `<span class="pill warn">Reporte en revision del admin</span>` : `<button type="button" class="btn sm" data-report="${mine.id}">Reportar victoria</button>`} ${sheetBtn(mine)} <a class="btn ghost sm" href="#h2h-${P.ME}-${P.TEAMS.indexOf(o)}">Scouting</a></p>`
}
function pendingSummary() {
  const me = myTeam(); if (!me) return "<h3>—</h3>"
  const open = P.TX.filter(t => (t.team_a === me.id || t.team_b === me.id) && ["pending_player", "pending_admin"].includes(t.status)).length
  const inbox = P.TX.filter(t => t.team_b === me.id && t.status === "pending_player").length
  return open ? `<h3>${open} movimiento(s) abiertos</h3><p>${inbox ? `${inbox} trade(s) esperan tu respuesta. ` : ""}Revisalos en "Tu mercado".</p>` : `<h3>Nada por ahora</h3><p>No tienes trades ni fichajes pendientes.</p>`
}

// ---------------- pronosticos y apodos (Supabase) ----------------
async function savePick(matchId, pick) {
  if (!P.USER) { location.hash = "#login"; throw new Error("Inicia sesion para hacer pronosticos.") }
  await rpc("save_prediction", { p_match: matchId, p_pick: pick })
}
// pronosticos de la semana: se fijan todos juntos (lock in) antes del jueves
async function lockPicks(week, picks) {
  if (!P.USER) { location.hash = "#login"; throw new Error("Inicia sesión para hacer pronósticos.") }
  return await rpc("lock_predictions", { p_week: week, p_picks: picks })
}
async function saveNick(name, nick) {
  const me = myTeam(); if (!me) return
  const q = nick
    ? supabase.from("pokemon_nicknames").upsert({ season_id: P.SEASON.id, team_id: me.id, pokemon_name: name, nickname: nick, updated_at: new Date().toISOString() }, { onConflict: "season_id,team_id,pokemon_name" })
    : supabase.from("pokemon_nicknames").delete().eq("season_id", P.SEASON.id).eq("team_id", me.id).eq("pokemon_name", name)
  const { error } = await q
  if (error) toast("No se pudo guardar el apodo: " + error.message)
}

// ---------------- noticias del CM en el inicio ----------------
function renderPosts() {
  if (!P.POSTS.length) return
  const home = document.getElementById("page-home"); if (!home) return
  const anchor = home.querySelector("section.block"); if (!anchor) return
  const sec = document.createElement("section")
  sec.className = "block"; sec.id = "homeNews"
  sec.innerHTML = `<div class="wrap"><div class="sec-head"><div><div class="label">De la liga</div><h2>Ultimas <em>noticias</em></h2></div></div>
    <div class="news-g">${P.POSTS.slice(0, 6).map(p => `<article class="news ${p.pinned ? "pin" : ""}">${p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy">` : ""}
      <div class="nb"><span class="label">${p.pinned ? "Fijado · " : ""}${new Date(p.created_at).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</span><h3>${esc(p.title)}</h3>${p.body ? `<p>${esc(p.body)}</p>` : ""}${p.link_url ? `<a class="link" href="${esc(p.link_url)}" target="_blank" rel="noopener">Ver mas</a>` : ""}</div></article>`).join("")}</div></div>`
  anchor.before(sec)
}

// ---------------- instalacion ----------------
export function installHooks(ppv) {
  P = ppv
  P.hooks = {
    logout, requestFA, pendingCard, doneExtras, dqBothCard, nextSeries, leagueNews, pendingSummary, savePick, lockPicks, saveNick, recovery: () => renderLogin("recovery"), renderFA,
    authError: m => { renderLogin("reset"); const el = document.getElementById("lgMsg"); if (el) { el.className = "msg-err"; el.textContent = m } },
    pages: {
      login: () => renderLogin(), mine: minePage, trades: () => renderWaivers(), temporadas: seasonsPage, emporio: renderEmporio, reglas: () => renderRules(P),
      admin: () => renderAdmin(P, { modal, toast, esc })
    }
  }
  setupCards(P, { modal, toast, esc }); setupRules(P)
}

export function afterApp(ppv) {
  P = ppv
  document.addEventListener("click", e => { const b = e.target.closest("[data-report]"); if (b) openReport(b.dataset.report)
    const sb = e.target.closest("[data-sheet]"); if (sb) openSheet(sb.dataset.sheet)
    const dq = e.target.closest("[data-dq]"); if (dq) openDQ(dq.dataset.dq)
    const ft = e.target.closest("[data-feat]"); if (ft) setFeat(ft.dataset.feat, ft.dataset.kind)
    const ae = e.target.closest("[data-avedit]"); if (ae) editAvatar(+ae.dataset.avedit)
    const udq = e.target.closest("[data-undodq]"); if (udq) undoDQ(udq.dataset.undodq)
    const rv = e.target.closest("[data-revive]"); if (rv) useRevive(rv.dataset.revive)
    if (e.target.closest("[data-editprof]")) openProfileEdit() })
  safeRun(loadMyProfileReq)
  safeRun(mineExtras); safeRun(draftRoom); safeRun(renderPosts); safeRun(revealNote); safeRun(leagueNews); safeRun(cardAnnounce); safeRun(injectAvatars); safeRun(predCoinsNote); safeRun(predPendingCard); safeRun(draftPoll); safeRun(hofRecords); safeRun(predRefresh)
  if (["#login", "#admin", "#temporadas", "#emporio", "#reglas"].includes(location.hash)) window.PPV_ROUTE?.()
}


// Panel del trainer: aviso de pronosticos pendientes (semana revelada, sin lock in y antes del jueves)
function predPendingCard() {
  document.getElementById("minePred")?.remove()
  if (P.IS_ARCHIVE || !P.USER || !(can("predictions.play") || can("all"))) return
  const host = document.querySelector("#page-mi-equipo .s-body"); if (!host) return
  const now = new Date()
  const weeks = [...new Set(P.PENDING.map(p => p.w))].sort((a, b) => a - b).filter(w => {
    if (P.PRED_LOCKS && P.PRED_LOCKS[w]) return false
    const d = P.predDeadline ? P.predDeadline(w) : null
    if (d && d <= now) return false
    return P.PENDING.some(p => p.w === w && !(P.ME >= 0 && (p.a === P.ME || p.b === P.ME)))
  })
  if (!weeks.length) return
  const w = weeks[0], d = P.predDeadline ? P.predDeadline(w) : null
  const n = P.PENDING.filter(p => p.w === w && !(P.ME >= 0 && (p.a === P.ME || p.b === P.ME))).length
  const sec = document.createElement("section"); sec.id = "minePred"; sec.className = "pend-task"
  sec.innerHTML = `<div class="pt-ic">🔮</div><div class="pt-tx"><span class="label">Pendiente</span><b>Pronósticos de la semana ${w}</b>
    <span>${n} ${n === 1 ? "serie" : "series"} por pronosticar · ${d ? `haz lock in antes del ${esc(d.toLocaleString("es-MX", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Mexico_City" }))}` : "haz lock in para fijarlos"}</span></div>
    <a class="btn" href="#pronosticos">Hacer mis pronósticos</a>`
  host.prepend(sec)
}

// Hall of Fame: si la temporada actual aun no tiene series jugadas, mostrar los numeros de la ultima temporada terminada
async function hofRecords() {
  const host = document.getElementById("hofRecords"); if (!host) return
  const h2 = host.closest("section")?.querySelector("h2"), lab = host.closest("section")?.querySelector(".sec-head .label")
  if ((P.RAW_MATCHES || []).length) { if (h2) h2.innerHTML = `La temporada ${P.SEASON.number} en <em>números</em>`; return }
  const { data: ss } = await supabase.from("seasons").select("*").lt("number", P.SEASON.number).order("number", { ascending: false })
  const prev = (ss || []).find(x => x.status === "finished") || (ss || [])[0]; if (!prev) return
  if (h2) h2.innerHTML = `La temporada ${prev.number} en <em>números</em>`
  if (lab) lab.textContent = `Fase regular y playoffs · temporada ${prev.number} terminada`
  host.innerHTML = `<div class="empty">Cargando los números de la temporada ${prev.number}…</div>`
  const session = (await supabase.auth.getSession()).data.session
  const Q = await loadSeason(prev, session)
  const T = Q.TEAMS, cv = t => Q.CONF[t.c]?.v || "var(--volt)", href = t => `?t=${prev.number}#team-${slugT(t)}`
  const sp = n => { const u = (Q.SPRITE && Q.SPRITE[n]) || sURL(n); return u ? `<img class="boxi" src="${u}" alt="" loading="lazy">` : "" }
  const matches = Q.RAW_MATCHES || []
  if (!matches.length) { host.innerHTML = `<div class="empty">No hay series registradas de la temporada ${prev.number}.</div>`; return }
  const best = T.slice().sort((a, b) => b.w - a.w || b.d - a.d)[0], bestD = T.slice().sort((a, b) => b.d - a.d)[0]
  const all = Q.PROFILES.flatMap((p, i) => p[5].map(r => [r, i]))
  const mk = all.slice().sort((a, b) => b[0][6] - a[0][6])[0]
  const kd = all.filter(x => x[0][6] >= 8).sort((a, b) => (b[0][6] / (b[0][7] || 1)) - (a[0][6] / (a[0][7] || 1)))[0] || mk
  const cnt = {}; (Q.GAMES || []).forEach(g => g.forEach(gm => gm.forEach(side => side.forEach(n => { cnt[n] = (cnt[n] || 0) + 1 }))))
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0] || ["—", 0]
  const sweeps = matches.filter(m => m[3].length === 2).length, threes = matches.length - sweeps
  const champ = T.findIndex(t => t.id === prev.champion_team_id)
  const sign = v => (v > 0 ? "+" : "") + v
  const rec = (ic, l, name, val, link, rc) => `<div class="hof-r"${rc ? ` style="--rc:${rc}"` : ""}><span class="ic">${ic}</span><span class="label">${l}</span><strong>${link ? `<a class="nm" href="${link}">${name}</a>` : name}</strong><b class="num">${val}</b></div>`
  host.innerHTML = [
    champ >= 0 ? rec(window.__crest(T[champ]), "Campeón", esc(T[champ].n), "🏆", href(T[champ]), cv(T[champ])) : "",
    rec(window.__crest(best), "Mejor récord", esc(best.n), `${best.w}-${best.l}`, href(best), cv(best)),
    rec(window.__crest(bestD), "Mejor balance de KOs", esc(bestD.n), sign(bestD.d), href(bestD), cv(bestD)),
    mk ? rec(sp(mk[0][0]), "Más KOs", `${esc(mk[0][0])} · #${esc(T[mk[1]].ab)}`, mk[0][6], href(T[mk[1]]), cv(T[mk[1]])) : "",
    kd ? rec(sp(kd[0][0]), "Mejor K/D (8+ KOs)", `${esc(kd[0][0])} · #${esc(T[kd[1]].ab)}`, (kd[0][6] / (kd[0][7] || 1)).toFixed(2), href(T[kd[1]]), cv(T[kd[1]])) : "",
    rec(sp(top[0]), "Pokémon más usado", esc(top[0]), `${top[1]} juegos`, ""),
    rec('<span class="crest" style="--sz:52px;--h1:hsl(45 90% 55%);--h2:hsl(35 90% 40%)">2-0</span>', "Series 2-0", "Ganadas sin perder un juego", sweeps, ""),
    rec('<span class="crest" style="--sz:52px;--h1:hsl(200 80% 55%);--h2:hsl(220 80% 40%)">3</span>', "Series a 3 juegos", "Las más peleadas", threes, "")
  ].join("")
}

// pronosticos: volver a leer mis lock ins y mis picks (por si la carga inicial no los trajo)
async function predRefresh() {
  if (!P.USER || P.IS_ARCHIVE) return
  const sid = P.SEASON.id
  const [lq, pq] = await Promise.all([
    supabase.from("prediction_locks").select("week,picks,locked_at").eq("season_id", sid).eq("user_id", P.USER.id),
    supabase.from("predictions").select("match_id,pick").eq("season_id", sid).eq("user_id", P.USER.id)
  ])
  let changed = false
  P.PRED_LOCKS = P.PRED_LOCKS || {}
  ;(lq.data || []).forEach(l => { if (!P.PRED_LOCKS[l.week]) { P.PRED_LOCKS[l.week] = l; changed = true } })
  const mp = window.__MYPICK
  if (mp) (pq.data || []).forEach(x => { if (mp[x.match_id] !== x.pick) { mp[x.match_id] = x.pick; changed = true } })
  if (changed) { window.__renderPicks?.(); predPendingCard() }
}
// ---------------- encuesta: mejor y peor draft ----------------
// Un voto por equipo desde el Panel del trainer; nadie ve el avance. Los resultados se publican
// en Draft cuando votaron todos los equipos (o si el comisionado la cierra antes).
const POLL = { mine: null, count: null, res: null, complete: false }
const teamById = id => P.TEAMS.findIndex(t => t.id === id)
async function pollLoad() {
  const sid = P.SEASON.id
  const [cnt, res, comp, mine] = await Promise.all([
    supabase.rpc("draft_poll_count", { p_season: sid }),
    supabase.rpc("draft_poll_results", { p_season: sid }),
    supabase.rpc("draft_poll_complete", { p_season: sid }),
    P.ME >= 0 && !P.IS_ARCHIVE ? supabase.from("draft_votes").select("best_team,worst_team,voter_team").eq("season_id", sid).eq("voter_team", myTeam()?.id || "") : Promise.resolve({ data: [] })
  ])
  POLL.count = typeof cnt.data === "number" ? cnt.data : null
  POLL.res = Array.isArray(res.data) && res.data.length ? res.data : null
  POLL.complete = comp.data === true
  POLL.mine = (mine.data || [])[0] || POLL.mine || null
}
const pollPublished = () => P.RULES.draft_poll === "closed" || POLL.complete
const pollCanVote = () => !P.IS_ARCHIVE && P.RULES.draft_poll === "open" && P.ME >= 0 && !POLL.mine && !POLL.complete
function pollForm() {
  const me = myTeam(), opts = P.TEAMS.map((t, i) => [t, i]).filter(([t]) => t.id !== me?.id).sort((a, b) => a[0].n.localeCompare(b[0].n))
  const sel = name => `<select name="${name}" required><option value="">Elige un equipo</option>${opts.map(([t]) => `<option value="${t.id}">${esc(t.n)}</option>`).join("")}</select>`
  return `<form class="poll-form">
    <label class="fld poll-best"><span>🏆 Mejor draft</span>${sel("best")}</label>
    <label class="fld poll-worst"><span>💀 Peor draft</span>${sel("worst")}</label>
    <div class="acts"><button class="btn" type="submit">Enviar mi voto</button><span class="poll-msg"></span></div>
    <p class="hint">Es un solo voto por equipo y no se puede cambiar. No puedes votar por tu propio equipo. Nadie ve cómo va la votación: los resultados se publican en la pestaña de Draft cuando voten los ${P.TEAMS.length} equipos.</p>
  </form>`
}
function pollWire(root) {
  const f = root.querySelector(".poll-form"); if (!f) return
  f.onsubmit = async e => {
    e.preventDefault()
    const best = f.best.value, worst = f.worst.value, msg = f.querySelector(".poll-msg")
    if (!best || !worst) { msg.className = "poll-msg msg-err"; msg.textContent = "Elige el mejor y el peor draft."; return }
    if (best === worst) { msg.className = "poll-msg msg-err"; msg.textContent = "Tienen que ser equipos distintos."; return }
    const nb = P.TEAMS[teamById(best)]?.n, nw = P.TEAMS[teamById(worst)]?.n
    if (!confirm(`¿Confirmas tu voto?\n\n🏆 Mejor draft: ${nb}\n💀 Peor draft: ${nw}\n\nNo se puede cambiar.`)) return
    const btn = f.querySelector("button[type=submit]"); btn.disabled = true
    const r = await supabase.rpc("cast_draft_vote", { p_best: best, p_worst: worst })
    if (r.error) { btn.disabled = false; msg.className = "poll-msg msg-err"; msg.textContent = r.error.message; return }
    POLL.mine = { best_team: best, worst_team: worst }
    toast("¡Gracias por votar! Los resultados salen en Draft cuando voten todos los equipos.")
    await pollLoad().catch(() => {}); renderPollMine(); renderPoll()
  }
}
function pollBars(key) {
  const rows = (POLL.res || []).map(r => ({ i: teamById(r.team_id), v: r[key] })).filter(r => r.i >= 0 && r.v > 0).sort((a, b) => b.v - a.v || P.TEAMS[a.i].n.localeCompare(P.TEAMS[b.i].n))
  const n = POLL.res?.[0]?.voters || 0, top = rows[0]?.v || 0
  if (!rows.length) return `<p class="hint">Sin votos.</p>`
  return `<ol class="poll-bars">${rows.map((r, k) => { const t = P.TEAMS[r.i], pct = n ? Math.round(r.v * 100 / n) : 0; return `<li class="${r.v === top ? "lead" : ""}" style="--c:${P.CONF[t.c].v};--w:${top ? Math.max(6, r.v * 100 / top) : 0}%">
      <span class="pb-pos num">${k + 1}</span>${window.__crest(t)}<a class="pb-n" href="#team-${slugT(t)}">${esc(t.n)}</a><span class="pb-bar"><i></i></span><b class="num">${r.v}</b><small>${pct}%</small></li>` }).join("")}</ol>`
}
const pollResults = () => `<div class="poll-res"><div class="poll-col best"><h3>🏆 Mejor draft</h3>${pollBars("best")}</div><div class="poll-col worst"><h3>💀 Peor draft</h3>${pollBars("worst")}</div></div>`
// pestaña Draft: resultados publicados (todos) o control del comisionado (solo staff)
function renderPoll() {
  const state = P.RULES.draft_poll
  const staff = can("draft.manage") && !P.IS_ARCHIVE
  let sec = document.getElementById("drPoll")
  const show = state && ((pollPublished() && POLL.res) || staff)
  if (!show) { if (sec) sec.remove(); return }
  if (!sec) {
    const host = document.querySelector("#page-draft .s-body"); if (!host) return
    sec = document.createElement("section"); sec.id = "drPoll"; sec.className = "poll-sec"; host.prepend(sec)
  }
  const winner = key => { const r = (POLL.res || []).filter(x => x[key] > 0).sort((a, b) => b[key] - a[key]); if (!r.length) return ""; return r.filter(x => x[key] === r[0][key]).map(x => P.TEAMS[teamById(x.team_id)]).filter(Boolean).map(t => esc(t.n)).join(" y ") }
  if (pollPublished() && POLL.res) {
    const n = POLL.res[0]?.voters || 0
    sec.innerHTML = `<div class="sec-head"><div><div class="label">Encuesta de la liga · votaron ${n} ${n === 1 ? "equipo" : "equipos"}</div><h2>El veredicto del <em>draft</em></h2></div>
        ${staff && state === "closed" && !POLL.complete ? `<div class="poll-admin"><button type="button" class="btn ghost sm" data-poll="open">Reabrir encuesta</button></div>` : ""}</div>
      <div class="poll-win"><div class="pw best"><span class="label">Mejor draft según la liga</span><b>${winner("best") || "—"}</b></div><div class="pw worst"><span class="label">Peor draft según la liga</span><b>${winner("worst") || "—"}</b></div></div>${pollResults()}`
  } else {
    sec.innerHTML = `<div class="sec-head"><div><div class="label">Solo lo ves tú (comisionado)</div><h2>Encuesta del <em>draft</em> en curso</h2></div>
        <div class="poll-admin"><button type="button" class="btn sm" data-poll="closed">Cerrar y publicar ya</button></div></div>
      <div class="poll-open"><p class="poll-mine">Han votado <b>${POLL.count ?? 0} de ${P.TEAMS.length}</b> equipos. Los resultados se publican solos en esta pestaña cuando voten todos.</p>
      ${POLL.res ? `<details class="poll-live"><summary>Ver resultados parciales</summary>${pollResults()}</details>` : ""}</div>`
  }
  sec.querySelectorAll("[data-poll]").forEach(b => b.onclick = async () => {
    const to = b.dataset.poll
    if (!confirm(to === "closed" ? "¿Cerrar la encuesta y publicar los resultados aunque no hayan votado todos?" : "¿Reabrir la encuesta? Los resultados dejarán de verse hasta que voten todos.")) return
    const r = await supabase.rpc("set_draft_poll", { p_state: to }); if (r.error) return toast(r.error.message)
    P.RULES.draft_poll = to; await pollLoad(); renderPoll(); renderPollMine(); toast(to === "closed" ? "Resultados publicados en Draft." : "Encuesta reabierta.")
  })
}
// Panel del trainer: la encuesta aparece hasta que el equipo vota
function renderPollMine() {
  let sec = document.getElementById("minePoll")
  if (!pollCanVote()) { if (sec) sec.remove(); return }
  if (!sec) {
    const host = document.querySelector("#page-mi-equipo .s-body"); if (!host) return
    sec = document.createElement("section"); sec.id = "minePoll"; sec.className = "poll-sec"; host.prepend(sec)
  }
  sec.innerHTML = `<div class="sec-head"><div><div class="label">Encuesta de la liga · tu voto cuenta</div><h2>¿Quién armó el mejor <em>draft</em>?</h2></div></div>
    <div class="poll-open">${pollForm()}</div>`
  pollWire(sec)
}
async function draftPoll() {
  if (!P.RULES.draft_poll) return
  await pollLoad(); renderPoll(); renderPollMine()
}
// calendario con revelado semanal: aviso en Matches con la siguiente fecha
function revealNote() {
  if (!P.weekHidden || P.IS_ARCHIVE) return
  const next = Array.from({ length: P.TOTAL_WEEKS }, (_, i) => i + 1).find(w => P.weekHidden(w))
  if (!next) return
  const host = document.querySelector("#page-matches .s-body") || document.getElementById("page-matches"); if (!host) return
  const n = document.createElement("div"); n.className = "reveal-note"
  n.innerHTML = `<span class="label">Calendario</span><b>La jornada ${next} se revela el ${esc(P.revealLabel(next))}</b><span>Los enfrentamientos se publican cada lunes a la 1:00 a.m. (hora del centro de México).</span>`
  host.prepend(n)
}
function safeRun(f) { Promise.resolve().then(f).catch(e => console.warn("[PPV]", e)) }

// ---------------- sprites animados al pasar el cursor (movimientos reales de 5a gen) ----------------
// Usa los GIF animados de Black/White (PokeAPI) recortados igual que el sprite fijo; si no existe, se queda el saltito.
const ANIM_BASE = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/"
const ANIM_HOST = ".dx,.pk,.fa-it,.pk-it,.db td,.pr-opt,.mp,.dq-it,.mv-row,.sc-row"
let ANIM = null, animLoading = null
const animMeta = () => ANIM ? Promise.resolve(ANIM) : (animLoading ||= fetch("/anim.json").then(r => r.ok ? r.json() : {}).catch(() => ({})).then(j => (ANIM = j)))
// la animacion se dibuja encima del sprite, al mismo tamaño y completa (puede salirse del cuadro: no se recorta)
function animStart(img) {
  if (!img || img.dataset.animOn) return
  const src = img.getAttribute("src") || "", m = src.match(/\/sprites\/([^/?#]+)\.png/); if (!m) return
  img.dataset.animOn = "1"
  animMeta().then(meta => {
    const d = meta[decodeURIComponent(m[1])]; if (!d || !img.dataset.animOn) { if (!d) img.classList.add("anim-none"); return }
    const [file, W, H, fx, fy, fw, fh] = d, url = ANIM_BASE + file + ".gif", pre = new Image()
    pre.onload = () => {
      if (!img.dataset.animOn) return
      const r = img.getBoundingClientRect(), box = Math.min(r.width, r.height); if (!box) return
      // el sprite fijo es un cuadro de lado S con el Pokemon centrado (abajo si es mas ancho que alto)
      const S = Math.max(fw, fh) + 2, k = box / S
      const ox = Math.floor((S - fw) / 2), oy = fh < fw ? S - fh - 1 : Math.floor((S - fh) / 2)
      const left = r.left + (r.width - box) / 2 + (ox - fx) * k, top = r.top + (r.height - box) / 2 + (oy - fy) * k
      const ov = document.createElement("img")
      ov.className = "anim-ov"; ov.alt = ""; ov.src = url
      ov.style.cssText = `left:${left + scrollX}px;top:${top + scrollY}px;width:${W * k}px;height:${H * k}px`
      document.body.appendChild(ov); img._animOv = ov
      img.classList.add("anim-on")
    }
    pre.src = url
  })
}
function animStop(img) {
  if (!img || !img.dataset.animOn) return
  delete img.dataset.animOn
  img._animOv?.remove(); img._animOv = null
  img.classList.remove("anim-on")
}
addEventListener("scroll", () => document.querySelectorAll("img[data-anim-on]").forEach(animStop), { passive: true })
if (window.matchMedia && matchMedia("(hover:hover)").matches) {
  document.addEventListener("mouseover", e => {
    const host = e.target.closest?.(ANIM_HOST); if (!host || host.contains(e.relatedTarget)) return
    animStart(host.querySelector('img[src*="/sprites/"]'))
  })
  document.addEventListener("mouseout", e => {
    const host = e.target.closest?.(ANIM_HOST); if (!host || host.contains(e.relatedTarget)) return
    host.querySelectorAll("img[data-anim-on]").forEach(animStop)
  })
}
