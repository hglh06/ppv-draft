// Emporio de la T5: monedas por perder, compra a ciegas por tipo y tier, mano de cartas,
// 1 carta por jornada y cartas boca abajo en el perfil de cada equipo.
import { rpc } from "./supabase.js"

export const CATS = {
  info: { name: "Información", short: "Info", color: "#3D8BFF",
    icon: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3.2"/>' },
  limit: { name: "Limitar al rival", short: "Limitar", color: "#FF4B4B",
    icon: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>' },
  own: { name: "Ventaja propia", short: "Ventaja", color: "#FFC93C",
    icon: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>' },
  market: { name: "Mercado", short: "Mercado", color: "#35D07F",
    icon: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>' },
  chaos: { name: "Caos", short: "Caos", color: "#FF6FB5",
    icon: '<path d="M21 4c-6 0-9 2-9 5s4 3 4 6-3 5-9 5"/><path d="M3 9c3 0 5 1 5 3s-2 3-5 3"/>' }
}
export const ORDER = ["info", "limit", "own", "market", "chaos"]
const ROMAN = ["", "I", "II", "III"]
const TIER_NAME = ["", "Básica", "Intermedia", "Dura"]

// dibujo propio de cada carta (trazos de 24x24)
const ART = {
  "pista-objeto": '<path d="M6 8h12l-1 13H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2M12 13v3"/>',
  "naturaleza": '<path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15"/><path d="M5 19l8-8"/>',
  "vistazo": '<circle cx="7" cy="15" r="4"/><circle cx="17" cy="15" r="4"/><path d="M11 15h2M4.5 12L7 5h3l1 6M19.5 12L17 5h-3l-1 6"/>',
  "set-descubierto": '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L21 21M8 10h4M10 8v4"/>',
  "spread-revelado": '<path d="M3 6h11M18 6h3M3 12h4M11 12h10M3 18h13M20 18h1"/><circle cx="16" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  "velocimetro": '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-6M8 17h8"/>',
  "lista-completa": '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>',
  "los-4-elegidos": '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  "movimiento-vetado": '<path d="M13 2L5 13h6l-1 9 8-11h-6z"/><path d="M3 3l18 18"/>',
  "sin-danzas-clima": '<path d="M7 18a4 4 0 0 1 0-8 6 6 0 0 1 11.3 2A3.5 3.5 0 0 1 17.5 18z"/><path d="M3 3l18 18"/>',
  "veto": '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  "sin-fake-out": '<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-1a5 5 0 0 1-4-2l-2.5-3.5a1.4 1.4 0 0 1 2.2-1.8L8 14"/><path d="M3 3l18 18"/>',
  "sin-tailwind": '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8"/><path d="M3 3l18 18"/>',
  "veto-total": '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M5.6 5.6l12.8 12.8"/>',
  "juega-con-5": '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M15 7h-5l-.5 4.5a3.5 3.5 0 1 1 0 4"/>',
  "ajuste-objeto": '<path d="M7 9h10l-1 12H8z"/><path d="M10 9V7a2 2 0 0 1 4 0v2M2 5l2.5-2.5L7 5M22 19l-2.5 2.5L17 19M4.5 2.5V9M19.5 21.5V15"/>',
  "ajuste-movimiento": '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  "cambio-caliente": '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-8z"/>',
  "set-doble": '<rect x="3" y="6" width="13" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v12"/>',
  "revancha-preparada": '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  "borron-cuenta-nueva": '<path d="M4 12a8 8 0 1 0 2.3-5.7"/><path d="M4 3v4h4"/>',
  "plan-maestro": '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2h6v4H9zM9 11h6M9 15h4"/>',
  "rebaja": '<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  "fichaje-tardio": '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  "primero-fila": '<path d="M5 22V3M5 4h13l-2.5 4.5L18 13H5"/>',
  "rebaja-doble": '<path d="M2 12V4h8l8 8-8 8z"/><path d="M13 4h1l8 8-8 8"/><circle cx="6" cy="8" r="1.3"/>',
  "fichaje-sin-castigo": '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  "presupuesto-5": '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3 3 7 3s7-1.3 7-3v-6"/>',
  "repetido-extra": '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  "semana-sin-banda": '<path d="M4 8c4-3 12-3 16 0M4 8l3 12M20 8l-3 12"/><path d="M3 3l18 18"/>',
  "semana-sin-bayas": '<circle cx="9" cy="14" r="5"/><circle cx="16" cy="12" r="4"/><path d="M12 5c1-2 3-3 5-3"/><path d="M3 3l18 18"/>',
  "semana-sin-velocidad": '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9"/><path d="M3 3l18 18"/>',
  "cts-para-todos": '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  "todos-con-5": '<circle cx="6" cy="8" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="12" cy="6" r="2.5"/><circle cx="8" cy="16" r="2.5"/><circle cx="16" cy="16" r="2.5"/>',
  "semana-singles": '<circle cx="7" cy="12" r="4"/><circle cx="17" cy="12" r="4"/><path d="M11 12h2"/>',
  "terremoto-mercado": '<path d="M2 12h4l2-6 3 12 3-9 2 5 2-2h4"/>'
}

let P, ui
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]))
const svg = (inner, size, sw = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`
const catIcon = (cat, size = 16) => svg(CATS[cat]?.icon || "", size)
const def = id => P.CARD_DEFS.find(d => d.id === id)
const tierPrice = t => P.RULES["card_price_t" + t]
const price = (cat, t) => { const v = (P.RULES.pack_prices || {})[cat + "|" + t]; return v === undefined || v === null || v === "" ? tierPrice(t) : +v }
const teamOf = id => P.TEAMS.find(t => t.id === id)
const slug = t => t ? t.n.toLowerCase().replace(/\s+/g, "-") : ""
const myTeamId = () => P.TEAMS[P.ME]?.id
const myHand = () => P.CARD_TABLE.filter(c => c.team_id === myTeamId() && c.status === "held")
const myUsed = () => P.CARD_TABLE.filter(c => c.team_id === myTeamId() && c.status === "used")
const open = () => !!P.RULES.cards_enabled && !P.IS_ARCHIVE
// dias de venta de sobres (ISO 1 = lunes), en hora CDMX; vacio = todos los dias
const DAY_N = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
const shopDays = () => (P.RULES.card_shop_days || []).filter(d => d >= 1 && d <= 7).sort((a, b) => a - b)
const todayCDMX = () => ({ Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 })[new Intl.DateTimeFormat("en-US", { timeZone: "America/Mexico_City", weekday: "short" }).format(new Date())]
export const shopOpen = () => !shopDays().length || shopDays().includes(todayCDMX())
const listDays = a => a.length === 1 ? a[0] : a.slice(0, -1).join(", ") + " y " + a[a.length - 1]
export const shopDaysText = () => { const d = shopDays(); if (!d.length) return ""
  const run = d.every((x, i) => !i || x === d[i - 1] + 1) && d.length >= 3
  return run ? `de ${DAY_N[d[0] - 1]} a ${DAY_N[d[d.length - 1] - 1]}` : `los ${listDays(d.map(x => DAY_N[x - 1] + (x >= 6 ? "s" : "")))}` }

const pips = t => `<span class="pc-pips" title="Tier ${t}">${[1, 2, 3].map(i => `<i class="${i <= t ? "on" : ""}"></i>`).join("")}</span>`
const seasonTag = () => `T${P.SEASON.number}${P.SEASON.subtitle ? " · " + P.SEASON.subtitle : ""}`
export function cardFace(d, extra = "") {
  if (!d) return ""
  const c = CATS[d.category] || CATS.chaos
  return `<article class="pcard" style="--cc:${c.color}" data-card="${esc(d.id)}" data-cat="${d.category}" data-tier="${d.tier}" ${extra}>
    <div class="pc-band"><span class="pc-cat">${catIcon(d.category, 12)}${esc(c.short)}</span>${pips(d.tier)}</div>
    <div class="pc-art">${svg(ART[d.id] || c.icon, 40, 1.6)}</div>
    <div class="pc-body"><span class="pc-tier">Tier ${ROMAN[d.tier]} · ${TIER_NAME[d.tier]}</span><h4>${esc(d.name)}</h4>
    <p class="pc-eff">${esc(d.effect)}</p>${d.rule ? `<p class="pc-rule">${esc(d.rule)}</p>` : ""}</div>
    <footer><span>Emporio</span><span>${esc(seasonTag())}</span></footer>
  </article>`
}
export function cardBack(cat, tier, label = "") {
  const c = CATS[cat] || { name: "Carta", color: "#55555e" }
  return `<article class="pcard back" style="--cc:${c.color}"><div class="pc-back">
    <span class="pc-back-ico">${cat ? catIcon(cat, 28) : "?"}</span><b>${esc(c.name)}</b>${tier ? pips(tier) : ""}${label ? `<small>${esc(label)}</small>` : ""}
    <span class="pc-back-brand">Emporio · ${esc(seasonTag())}</span></div></article>`
}


// ---------- dialogos con el diseño del sitio ----------
function askBuy({ color, kicker, title, html, ok = "Comprar", input = null }) {
  return new Promise(res => {
    let done = false
    const m = ui.modal(`<div class="emp-ask"><div class="label">${kicker}</div><h2>${title}</h2>${html || ""}
      ${input ? `<label class="fld" style="margin-top:12px"><span>${esc(input.label)}</span><input class="inp" id="askIn" type="number" min="1" value="${esc(input.value)}"></label>` : ""}
      <div class="acts emp-ask-acts"><button type="button" class="btn" id="askOk">${ok}</button><button type="button" class="btn ghost" id="askNo">Cancelar</button></div></div>`, color)
    m.el.classList.add("offer-panel", "emp-ask-panel")
    const finish = v => { if (done) return; done = true; res(v) }
    const drawer = document.getElementById("drawer")
    const obs = new MutationObserver(() => { if (drawer.hidden) { obs.disconnect(); finish(false) } }); obs.observe(drawer, { attributes: true, attributeFilter: ["hidden"] })
    m.el.querySelector("#askNo").onclick = () => { m.close() }
    m.el.querySelector("#askOk").onclick = () => { const v = input ? m.el.querySelector("#askIn").value : true; obs.disconnect(); finish({ value: v, modal: m }) }
    m.el.querySelector(input ? "#askIn" : "#askOk")?.focus()
  })
}
// ---------- sonidos del sobre (Web Audio, sin archivos) ----------
let AC = null
const ac = () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume() } catch (e) { } return AC }
function noise(dur, { freq = 1200, q = .8, gain = .3, type = "bandpass", start = 0, sweep = null } = {}) {
  const a = ac(); if (!a) return
  const t = a.currentTime + start, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  const src = a.createBufferSource(); src.buffer = buf
  const f = a.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur)
  const g = a.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur)
  src.connect(f); f.connect(g); g.connect(a.destination); src.start(t); src.stop(t + dur)
}
function tone(f, dur, { type = "triangle", gain = .18, start = 0, slide = null } = {}) {
  const a = ac(); if (!a) return
  const t = a.currentTime + start, o = a.createOscillator(), g = a.createGain()
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + dur)
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + .02)
}
const SFX = {
  drop() { tone(220, .25, { type: "sine", gain: .25, slide: 90 }); noise(.18, { freq: 400, gain: .15, type: "lowpass" }) },
  shake() { for (let i = 0; i < 6; i++) noise(.07, { freq: 900 + i * 60, gain: .12, start: i * .16, q: 2 }) },
  rip() { noise(.35, { freq: 2500, sweep: 6000, gain: .35, type: "highpass", q: .5 }); tone(140, .3, { type: "sawtooth", gain: .06, slide: 60 }) },
  rise() { tone(330, .7, { type: "sine", gain: .12, slide: 990 }) },
  reveal(tier) {
    const chords = { 1: [523.25, 659.25, 783.99], 2: [587.33, 739.99, 880, 1174.66], 3: [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] }[tier] || [523.25, 659.25, 783.99]
    chords.forEach((f, i) => tone(f, 1.2, { type: i % 2 ? "triangle" : "square", gain: .09, start: i * .07 }))
    if (tier === 3) { for (let i = 0; i < 10; i++) tone(1800 + Math.random() * 1600, .25, { type: "sine", gain: .05, start: .3 + i * .08 }); noise(.9, { freq: 7000, gain: .06, type: "highpass", start: .2 }) }
  }
}

const packHtml = (cat, tier) => { const c = CATS[cat]
  return `<div class="pack" style="--cc:${c.color}"><div class="pack-top"><i></i></div><div class="pack-body"><span class="pack-shine"></span>
    <span class="pack-ico">${catIcon(cat, 34)}</span><b>${esc(c.name)}</b>${pips(tier)}<small>Emporio · ${esc(seasonTag())}</small></div></div>` }

// jornada en la que se usaria una carta hoy: la de mi siguiente serie por jugar
function nextWeek() {
  const mine = P.PENDING.filter(p => p.a === P.ME || p.b === P.ME).map(p => p.w).filter(Boolean)
  if (mine.length) return Math.min(...mine)
  const done = (P.RAW_MATCHES || []).map(m => m.w || m[0]).filter(n => typeof n === "number")
  return Math.max(1, ...(done.length ? [Math.max(...done) + 1] : [1]))
}
function weekInPlay() {
  const ws = P.PENDING.map(p => p.w).filter(Boolean)
  return ws.length ? Math.min(...ws) : Math.max(0, ...P.CARD_TABLE.map(c => c.used_week || 0))
}

// ---------- perfil de equipo: su mano boca abajo y la carta usada ----------
export function cardSlot(ti) {
  const t = P.TEAMS[ti]; if (!t || !P.RULES.cards_enabled) return ""
  const mine = ti === P.ME
  const held = P.CARD_TABLE.filter(c => c.team_id === t.id && c.status === "held")
  const used = P.CARD_TABLE.filter(c => c.team_id === t.id && c.status === "used").sort((a, b) => (b.used_week || 0) - (a.used_week || 0))[0]
  const max = P.RULES.cards_max_hand || 3
  const coins = mine ? P.MY_COINS : (P.COINS || {})[t.id] ?? 0
  return `<section class="p-cards-sec"><div class="sec-head"><div><div class="label">Emporio · ${held.length}/${max} cartas en la mano</div><h2>Sus <em>cartas</em></h2></div><span class="p-coins"><i class="coin" aria-hidden="true"></i><b class="num">${coins}</b> moneda${coins === 1 ? "" : "s"}</span></div><div class="p-cards">
    <div class="p-cards-row">${held.map(c => { const d = c.card_id ? def(c.card_id) : null; return `<div class="p-card-mini" tabindex="0">${d ? cardFace(d) : cardBack(c.category, c.tier)}</div>` }).join("")}
    ${used ? `<div class="p-card-mini used" tabindex="0"><span class="label">Jugó en J${used.used_week}</span>${cardFace(def(used.card_id))}</div>` : ""}</div>
    ${!held.length && !used ? `<p class="hint">${mine ? "No tienes cartas todavía." : "No tiene cartas todavía."}</p>` : ""}
    ${mine ? `<a class="btn sm" href="#emporio">Ir al Emporio</a>` : `<small>Todos ven el tipo y el tier; la carta se revela cuando la juega. Pasa el cursor para verla en grande.</small>`}</div></section>`
}

let FILTER = { cat: "all", tier: "all" }
function applyFilter(root) {
  root.querySelectorAll("[data-fcat]").forEach(el => {
    const ok = (FILTER.cat === "all" || el.dataset.fcat === FILTER.cat) && (FILTER.tier === "all" || el.dataset.ftier === FILTER.tier)
    el.hidden = !ok
  })
  root.querySelectorAll("[data-fsec]").forEach(sec => { sec.hidden = !sec.querySelector("[data-fcat]:not([hidden])") })
  root.querySelectorAll("[data-fchip]").forEach(b => { const [k, v] = b.dataset.fchip.split(":"); b.setAttribute("aria-pressed", String(FILTER[k] === v)) })
  const n = root.querySelectorAll(".emp-catalog [data-fcat]:not([hidden])").length
  const cnt = root.querySelector("#empCount"); if (cnt) cnt.textContent = `${n} carta${n === 1 ? "" : "s"}`
}

// boton de cada carta en la mano
function handBtn(c) {
  const pend = (P.TX || []).find(t => t.card_hand_id === c.hand_id && t.status === "pending_admin")
  if (pend) return `<span class="pill warn" title="Si el comisionado la rechaza o la echas para atrás, regresa a tu mano">En tu solicitud de FA (${esc((pend.receive || []).join(", ") || "—")})</span>`
  if (FA_CARDS.includes(c.card_id)) return `<button type="button" class="btn sm" data-use="${c.hand_id}" title="Se usa al pedir un cambio con free agency">Usar al fichar</button>`
  if (c.card_id === "mezclar") return `<span class="pill">Próximamente</span>`
  return `<button type="button" class="btn sm" data-use="${c.hand_id}">Usar en J${Math.max(nextWeek(), P.WEEK_NOW || 1)}</button>`
}
export function renderEmporio() {
  const el = document.getElementById("page-emporio"); if (!el) return
  const R = P.RULES, me = P.TEAMS[P.ME], hand = myHand(), max = R.cards_max_hand || 3
  const inPlayWeek = weekInPlay()
  const inPlay = P.CARD_TABLE.filter(c => c.status === "used" && c.used_week === inPlayWeek)
  const active = P.CARD_DEFS.filter(d => d.active)
  const coins = n => `${n} moneda${n === 1 ? "" : "s"}`
  const chip = (k, v, label, color) => `<button type="button" class="emp-chip" data-fchip="${k}:${v}" ${color ? `style="--cc:${color}"` : ""}>${label}</button>`
  const earn = `${R.coins_per_series_win ? `${coins(R.coins_per_series_win)} por serie ganada, ` : ""}${R.coins_loss_close != null && R.coins_loss_close !== R.coins_per_series_loss ? `${coins(R.coins_per_series_loss)} si pierdes 2-0 y ${coins(R.coins_loss_close)} si pierdes 2-1` : `${coins(R.coins_per_series_loss)} por serie perdida`}${R.coins_per_game_loss ? ` + ${coins(R.coins_per_game_loss)} por game perdido` : ""}`
  const products = ORDER.flatMap(k => [1, 2, 3].map(t => {
    const n = active.filter(d => d.category === k && d.tier === t).length; if (!n) return ""
    const p = price(k, t), why = !me ? "" : !shopOpen() ? "Cerrado hoy" : hand.length >= max ? "Mano llena" : P.MY_COINS < p ? "No te alcanza" : ""
    return `<div class="emp-prod" data-fcat="${k}" data-ftier="${t}" style="--cc:${CATS[k].color}">
      <div class="emp-prod-art"><div class="emp-stack">${cardBack(k, t)}</div></div>
      <div class="emp-prod-info"><span class="label">${CATS[k].name}</span><h3>Tier ${ROMAN[t]}</h3><small class="emp-tn">${TIER_NAME[t]}</small>
        <span class="emp-prod-n">1 al azar de ${n} carta${n === 1 ? "" : "s"}</span></div>
      <div class="emp-prod-buy"><span class="emp-price num">${p}<small>monedas</small></span>
        ${open() && me ? (why ? `<span class="emp-why">${why}</span>` : `<button type="button" class="btn sm" data-buy="${k}|${t}">Comprar</button>`) : ""}</div></div>`
  })).join("")
  el.innerHTML = `<section class="t-hero emp-hero"><div class="wrap"><div class="emp-hero-row"><div>
      <div class="label">Temporada ${P.SEASON.number} · ${esc(P.SEASON.subtitle || "")}</div><h1 class="cards-h1">Emporio</h1>
      <p class="cards-lede">${R.cards_enabled ? `Ganas ${earn}${R.coins_in_playoffs ? ", también en playoffs" : ""}. Compras a ciegas: eliges tipo y tier y te toca una carta al azar. Máximo ${max} en la mano y 1 por jornada.` : "El Emporio está cerrado en esta temporada."}</p></div>
      ${me && open() ? `<div class="emp-wallet"><span class="label">Tu saldo</span><b class="num">${P.MY_COINS}</b><span>monedas</span><div class="emp-handbar">${Array.from({ length: max }, (_, i) => `<i class="${i < hand.length ? "on" : ""}"></i>`).join("")}<em>${hand.length}/${max} cartas</em></div></div>` : ""}
      ${open() && !P.USER ? `<a class="btn" href="#login">Inicia sesión para comprar</a>` : ""}</div></div></section>
    <div class="emp-filters"><div class="wrap"><div class="emp-fgroup"><span class="label">Tipo</span>${chip("cat", "all", "Todos")}${ORDER.map(k => chip("cat", k, `${catIcon(k, 14)}${CATS[k].short}`, CATS[k].color)).join("")}</div>
      <div class="emp-fgroup"><span class="label">Tier</span>${chip("tier", "all", "Todos")}${[1, 2, 3].map(t => chip("tier", String(t), `Tier ${ROMAN[t]}`)).join("")}</div></div></div>
    <div class="wrap s-body emp-body">
      ${open() && P.USER && !me ? `<p class="hint">Tu cuenta no tiene equipo en esta temporada, así que no puedes comprar.</p>` : ""}
      <section class="emp-sec" data-fsec><div class="emp-sec-h"><h2>Sobres</h2><span class="label">Cada sobre trae 1 carta al azar${shopDaysText() ? ` · se venden ${shopDaysText()} (hora CDMX)` : ""}</span></div>
        ${open() && !shopOpen() ? `<p class="emp-closed">La tienda de sobres está cerrada hoy. Los sobres se venden ${shopDaysText()} (hora CDMX).</p>` : ""}
        <div class="emp-prods">${products}</div></section>
      ${R.rest_enabled || R.revive_price != null || slotLocked() ? reviveSec(me) : ""}
      ${me && (hand.length || myUsed().length) ? `<section class="emp-sec"><div class="emp-sec-h"><h2>Tu mano</h2><span class="label">Usa 1 por jornada · todos la verán</span></div>
        <div class="emp-hand">${hand.map(c => `<div class="hand-c">${cardFace(def(c.card_id))}${handBtn(c)}</div>`).join("")}
        ${myUsed().sort((a, b) => b.used_week - a.used_week).slice(0, 4).map(c => `<div class="hand-c used">${cardFace(def(c.card_id))}<span class="label">Usada en J${c.used_week}</span></div>`).join("")}</div></section>` : ""}
      ${inPlay.length ? `<section class="emp-sec"><div class="emp-sec-h"><h2>En juego · Jornada ${inPlayWeek}</h2></div>
        <div class="emp-cards">${inPlay.map(c => { const t = teamOf(c.team_id); return `<div class="cb-item">${cardFace(def(c.card_id))}<a href="#team-${slug(t)}">${t ? window.__crest(t) : ""}<span>${esc(t?.n || "?")}</span></a></div>` }).join("")}</div></section>` : ""}
      <section class="emp-sec emp-catalog" data-fsec><div class="emp-sec-h"><h2>Catálogo</h2><span class="label" id="empCount"></span></div>
        <div class="emp-cards">${ORDER.flatMap(k => [1, 2, 3].flatMap(t => active.filter(d => d.category === k && d.tier === t).map(d => `<div class="emp-cwrap" data-fcat="${k}" data-ftier="${t}">${cardFace(d)}</div>`))).join("")}</div></section>
    </div>`
  const hd = document.querySelector("header.nav"); if (hd) el.style.setProperty("--nav-h", ((parseFloat(getComputedStyle(hd).top) || 0) + hd.offsetHeight) + "px")
  applyFilter(el)
  el.onclick = e => { const b = e.target.closest("[data-fchip]"); if (!b) return; const [k, v] = b.dataset.fchip.split(":"); FILTER[k] = v; applyFilter(el) }
}

// objeto Pocion (item "revive"): evita que un Pokemon descanse
// espacio extra del roster: al inicio se draftean menos Pokemon que el tope; el resto se compra aqui
export const draftSlots = () => Math.min(P.RULES.draft_slots ?? P.RULES.roster_size, P.RULES.roster_size)
export const slotLocked = () => draftSlots() < P.RULES.roster_size
export const rosterCap = teamId => Math.min(P.RULES.roster_size, draftSlots() + (P.ITEMS || []).filter(i => i.team_id === teamId && i.item === "slot" && i.status !== "discarded").length)
const SLOT_ICON = '<svg viewBox="0 0 24 24" width="58" height="58" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M12 8v8M8 12h8"/></svg>'
function slotProd(me) {
  if (!slotLocked()) return ""
  const R = P.RULES, cap = me ? rosterCap(me.id) : draftSlots(), full = cap >= R.roster_size, noPrice = R.extra_slot_price == null
  const why = noPrice ? "Precio por definir" : !me ? "" : full ? "Ya lo tienes" : P.MY_COINS < R.extra_slot_price ? "No te alcanza" : ""
  return `<div class="emp-prod emp-item" style="--cc:#35D07F">
      <div class="emp-prod-art"><div class="emp-revive">${SLOT_ICON}</div></div>
      <div class="emp-prod-info"><span class="label">Roster</span><h3>Espacio extra</h3><small class="emp-tn">Desbloquea el lugar ${R.roster_size}</small>
        <span class="emp-prod-n">Se draftean ${draftSlots()} Pokémon y el lugar ${R.roster_size} empieza bloqueado. Cómpralo para fichar un agente libre más o recibir un trade de más.${me ? ` Tu roster: ${cap} espacios.` : ""}</span></div>
      <div class="emp-prod-buy"><span class="emp-price num">${noPrice ? "—" : R.extra_slot_price}<small>monedas</small></span>
        ${open() && me ? (why ? `<span class="emp-why">${why}</span>` : `<button type="button" class="btn sm" data-buyslot>Comprar</button>`) : ""}</div></div>`
}
async function buySlot() {
  const R = P.RULES
  const a = await askBuy({ color: "#35D07F", kicker: "Roster", title: "¿Comprar el espacio extra?", ok: `Comprar por ${R.extra_slot_price}`,
    html: `<p>Tu roster pasa de ${draftSlots()} a ${R.roster_size} espacios por el resto de la temporada. Después llénalo con un agente libre o un trade.</p><p class="emp-ask-price"><span class="num">${R.extra_slot_price}</span> monedas</p><p class="hint">Tienes ${P.MY_COINS}.</p>` })
  if (!a) return
  a.modal.close()
  try {
    const r = await rpc("buy_slot")
    P.ITEMS = P.ITEMS || []; P.ITEMS.push({ id: r.item_id, team_id: myTeamId(), item: "slot", status: "used" }); P.MY_COINS = r.balance; if (P.COINS) P.COINS[myTeamId()] = r.balance
    ui.toast(`Listo: ya tienes ${r.cap} espacios. Ficha a un agente libre para llenarlo.`); renderEmporio()
  } catch (err) { ui.toast(err.message || String(err)) }
}

function reviveSec(me) {
  const R = P.RULES, held = (P.ITEMS || []).filter(i => me && i.team_id === me.id && i.item === "revive" && i.status === "held").length
  const bought = (P.ITEMS || []).filter(i => me && i.team_id === me.id && i.item === "revive" && i.status !== "discarded").length
  const capped = R.revive_max_per_team != null && bought >= R.revive_max_per_team
  const noPrice = R.revive_price == null
  const why = noPrice ? "Precio por definir" : !me ? "" : capped ? "Llegaste al tope" : P.MY_COINS < R.revive_price ? "No te alcanza" : ""
  const potion = R.rest_enabled || R.revive_price != null
  return `<section class="emp-sec"><div class="emp-sec-h"><h2>Objetos</h2>${potion && R.revive_max_per_team != null ? `<span class="label">Pociones: máximo ${R.revive_max_per_team} por temporada</span>` : ""}</div>
    <div class="emp-prods">${slotProd(me)}${potion ? `<div class="emp-prod emp-item" style="--cc:#FFB62E">
      <div class="emp-prod-art"><div class="emp-revive"><svg viewBox="0 0 24 24" width="58" height="58" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M9.5 3h5M10 3v4.2L5.6 15a4.6 4.6 0 0 0 4 6.9h4.8a4.6 4.6 0 0 0 4-6.9L14 7.2V3"/><path d="M7.2 14h9.6" opacity=".8"/><path d="M9.5 17.5h.01M12.5 16.5h.01M11 19h.01"/></svg></div></div>
      <div class="emp-prod-info"><span class="label">Objeto</span><h3>Poción</h3><small class="emp-tn">Evita el descanso</small>
        <span class="emp-prod-n">Úsala en un Pokémon que llegó a los faints de descanso: juega su siguiente serie y su contador vuelve a 0.${me ? ` Tienes ${held}.` : ""}</span></div>
      <div class="emp-prod-buy"><span class="emp-price num">${noPrice ? "—" : R.revive_price}<small>monedas</small></span>
        ${open() && me ? (why ? `<span class="emp-why">${why}</span>` : `<button type="button" class="btn sm" data-buyrevive>Comprar</button>`) : ""}</div></div>` : ""}</div></section>`
}
async function buyRevive() {
  const a = await askBuy({ color: "#FFB62E", kicker: "Objeto", title: "¿Comprar una Poción?", ok: `Comprar por ${P.RULES.revive_price}`,
    html: `<p>Lo usas desde <b>Mi equipo</b> en un Pokémon que tenga que descansar: juega y su contador vuelve a 0.</p><p class="emp-ask-price"><span class="num">${P.RULES.revive_price}</span> monedas</p><p class="hint">Tienes ${P.MY_COINS}.</p>` })
  if (!a) return
  a.modal.close()
  try {
    const r = await rpc("buy_revive")
    P.ITEMS = P.ITEMS || []; P.ITEMS.push({ id: r.item_id, team_id: myTeamId(), item: "revive", status: "held" }); P.MY_COINS = r.balance; if (P.COINS) P.COINS[myTeamId()] = r.balance
    ui.toast("Compraste una Poción. Úsala desde Mi equipo cuando un Pokémon tenga que descansar."); renderEmporio()
  } catch (err) { ui.toast(err.message || String(err)) }
}

async function buy(cat, tier) {
  const c = CATS[cat], p = price(cat, tier)
  const a = await askBuy({ color: c.color, kicker: `${c.name} · Tier ${ROMAN[tier]}`, title: "¿Abrir un sobre?",
    html: `<div class="emp-ask-row"><div class="emp-ask-pack">${packHtml(cat, tier)}</div><div><p>Te toca <b>una carta al azar</b> de ${esc(c.name)} tier ${ROMAN[tier]}.</p>
      <p class="emp-ask-price"><span class="num">${p}</span> monedas</p><p class="hint">Tienes ${P.MY_COINS}. Te quedarían ${P.MY_COINS - p}.</p></div></div>`, ok: `Comprar por ${p}` })
  if (!a) return
  const m = a.modal
  m.el.innerHTML = `<div class="offer pack-open"><div class="label">${esc(c.name)} · Tier ${ROMAN[tier]}</div><h2 id="poTitle">Abriendo…</h2>
    <div class="pack-stage" data-st="0" style="--cc:${c.color}"><div class="pack-burst"></div><div class="pack-rays"></div>
      ${packHtml(cat, tier)}<div class="pack-card"><div class="flip"><div class="flip-in">${cardBack(cat, tier)}<div class="pc-slot"></div></div></div></div></div>
    <p class="hint" id="poNote" style="margin-top:14px">&nbsp;</p><div class="acts" id="poActs" hidden><button type="button" class="btn" data-x>Listo</button></div></div>`
  m.el.classList.add("pack-panel")
  const stage = m.el.querySelector(".pack-stage"), wait = ms => new Promise(r => setTimeout(r, ms))
  const reqP = rpc("buy_card", { p_category: cat, p_tier: tier })
  try {
    ac(); await wait(60); stage.dataset.st = "1"; SFX.drop(); setTimeout(() => SFX.shake(), 600)   // cae y tiembla
    const [r] = await Promise.all([reqP, wait(1500)])
    const d = def(r.card_id)
    stage.querySelector(".pc-slot").outerHTML = cardFace(d)
    P.CARD_TABLE.push({ hand_id: r.hand_id, team_id: myTeamId(), status: "held", category: cat, tier, card_id: r.card_id })
    P.MY_COINS = r.balance; if (P.COINS) P.COINS[myTeamId()] = r.balance
    stage.dataset.st = "2"; SFX.rip(); await wait(550)       // se rompe la bolsa
    stage.dataset.st = "3"; SFX.rise(); await wait(900)      // sale la carta
    stage.dataset.st = "4"; stage.querySelector(".flip").classList.add("on"); SFX.reveal(tier)   // se voltea
    if (tier === 3) stage.classList.add("legend")
    m.el.querySelector("#poTitle").textContent = `¡${d?.name || "Te tocó"}!`
    m.el.querySelector("#poNote").textContent = `Te queda${r.balance === 1 ? "" : "n"} ${r.balance} moneda${r.balance === 1 ? "" : "s"}. Úsala desde tu mano (1 por jornada).`
    m.el.querySelector("#poActs").hidden = false
    renderEmporio()
  } catch (err) { m.close(); ui.toast(err.message || String(err)) }
}

// cartas que se juegan al pedir un cambio con free agency (en Trades), no desde la mano
export const FA_CARDS = ["rebaja", "rebaja-doble", "fichaje-tardio", "fichaje-sin-castigo", "repetido-extra"]
export const askConfirm = (...a) => askBuy(...a)
export const cardDef = id => def(id)
// lo que pasa al usarla (para el aviso de confirmacion)
const USE_NOTE = {
  "primero-fila": "Pasas a ser el #1 en el orden de waivers en cuanto la uses.",
  "presupuesto-5": "Tu tope de puntos sube 5 para el resto de la temporada.",
  "semana-sin-velocidad": "Nadie podrá hacer trades ni cambios con free agency esa jornada.",
  "cts-para-todos": "Esa jornada nadie sube team sheet: se juega con CTS para todos.",
  "semana-singles": "Todas las series de esa jornada se juegan y reportan al mejor de 1."
}
async function useCard(handId) {
  const c = P.CARD_TABLE.find(x => x.hand_id === handId); const d = c && def(c.card_id); if (!d) return
  const cc = CATS[d.category]?.color
  if (FA_CARDS.includes(d.id)) {
    const a = await askBuy({ color: cc, kicker: "Carta de fichaje", title: d.name, ok: "Ir a Trades",
      html: `<div class="emp-ask-row"><div class="emp-ask-pack">${cardFace(d)}</div><div><p>Esta carta se usa <b>al pedir un cambio con free agency</b>: en Trades elige al Pokémon que quieres y en la solicitud te preguntará si quieres usar <b>${esc(d.name)}</b>.</p><p class="hint">Si el comisionado rechaza la solicitud o la echas para atrás, la carta regresa a tu mano.</p></div></div>` })
    if (!a) return
    a.modal.close(); location.hash = "#trades"; return
  }
  if (d.id === "mezclar") return ui.toast("Mezclar todavía no se puede usar: la estamos programando.")
  const w = Math.max(nextWeek(), P.WEEK_NOW || 1)
  const a = await askBuy({ color: cc, kicker: "Usar carta", title: `¿Seguro que quieres usar ${esc(d.name)}?`, ok: "Sí, usarla",
    html: `<div class="emp-ask-row"><div class="emp-ask-pack">${cardFace(d)}</div><div>${USE_NOTE[d.id] ? `<p><b>${USE_NOTE[d.id]}</b></p>` : ""}<p>Solo puedes usar <b>1 carta por jornada</b>, no se puede deshacer y <b>a toda la liga le va a aparecer</b> que la usaste.</p></div></div>`,
    input: { label: "Jornada", value: w } })
  if (!a) return
  a.modal.close()
  const wk = parseInt(a.value, 10); if (!wk) return ui.toast("Escribe el número de jornada.")
  try {
    await rpc("use_card", { p_hand: handId, p_week: wk })
    Object.assign(c, { status: "used", used_week: wk, used_at: new Date().toISOString() })
    markSeen(handId)
    if (d.id === "presupuesto-5") { const t = P.TEAMS[P.ME]; if (t) { t.maxp = (t.maxp || P.RULES.max_points) + 5; t.bonus = (t.bonus || 0) + 5 } }
    if (d.id === "primero-fila") { const me = myTeamId(), mine = (P.WAIVERS || []).find(x => x.team_id === me); if (mine) { (P.WAIVERS || []).forEach(x => { if (x.position < mine.position) x.position++ }); mine.position = 1 } }
    ui.toast(`Usaste ${d.name} en la jornada ${wk}. Ya le aparece a toda la liga.`)
    renderEmporio()
  } catch (err) { ui.toast(err.message || String(err)) }
}

// ---------- aviso a toda la liga cuando alguien usa una carta ----------
const SEEN_KEY = "ppvCardsSeen"
const seenSet = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]")) } catch (e) { return new Set() } }
function markSeen(...ids) { try { const s = seenSet(); ids.forEach(i => s.add(i)); localStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-400))) } catch (e) { } }
export function cardAnnounce() {
  // ya no se abre ventana al entrar: las cartas nuevas se marcan como "Nuevo" en la seccion de Home (mas abajo)
  return
  if (!P.RULES.cards_enabled || P.IS_ARCHIVE) return
  const seen = seenSet(), me = myTeamId(), since = Date.now() - 8 * 864e5
  const fresh = P.CARD_TABLE.filter(c => c.status === "used" && c.card_id && c.used_at && new Date(c.used_at).getTime() > since && !seen.has(c.hand_id))
  const show = fresh.filter(c => c.team_id !== me)
  if (!show.length) { if (fresh.length) markSeen(...fresh.map(c => c.hand_id)); return }
  show.sort((a, b) => new Date(b.used_at) - new Date(a.used_at))
  const m = ui.modal(`<div class="card-ann"><div class="label">Emporio · cartas usadas</div><h2>${show.length === 1 ? "Alguien usó una carta" : `Se usaron ${show.length} cartas`}</h2>
    <div class="ca-list">${show.map(c => { const d = def(c.card_id), t = teamOf(c.team_id)
      return `<div class="ca-it"><div class="ca-card">${cardFace(d)}</div><div class="ca-tx"><span class="label">${esc(CATS[d?.category]?.name || "Carta")} · Jornada ${c.used_week}</span><b>${esc(t?.n || "Un equipo")} usó ${esc(d?.name || "")}</b><p>${esc(d?.effect || "")}</p>${USE_NOTE[c.card_id] && d?.category === "chaos" ? `<p class="ca-hint">${USE_NOTE[c.card_id]}</p>` : ""}</div></div>` }).join("")}</div>
    <div class="acts"><button type="button" class="btn" id="caOk">Enterado</button><a class="btn ghost" href="#emporio" id="caGo">Ver Emporio</a></div></div>`, CATS[def(show[0].card_id)?.category]?.color)
  markSeen(...fresh.map(c => c.hand_id))
  m.el.querySelector("#caOk").onclick = () => m.close()
  m.el.querySelector("#caGo").onclick = () => m.close()
}

export function setupCards(ppv, tools) {
  P = ppv; ui = tools
  P.CARD_DEFS = P.CARD_DEFS || []; P.CARD_TABLE = P.CARD_TABLE || []; P.MY_COINS = P.MY_COINS || 0
  window.__cardSlot = ti => { try { return cardSlot(ti) } catch (e) { return "" } }
  // espacios bloqueados en el roster del perfil de cada equipo
  window.__lockedSlots = ti => { try {
    const t = P.TEAMS[ti]; if (!t || !slotLocked()) return ""
    const n = (P.PROFILES[ti]?.[5] || []).length, cap = rosterCap(t.id), R = P.RULES
    if (!n) return ""
    const free = Math.max(0, cap - n), locked = R.roster_size - cap
    return Array.from({ length: free }, () => `<article class="pk slot-free"><div class="slot-in"><b>Espacio libre</b><span>Disponible para un agente libre</span></div></article>`).join("")
      + Array.from({ length: locked }, () => `<article class="pk slot-locked"><div class="slot-in"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><b>Espacio bloqueado</b><span>${ti === P.ME ? `<a href="#emporio">Desbloquéalo en el Emporio</a>` : "Se desbloquea en el Emporio"}</span></div></article>`).join("")
  } catch (e) { return "" } }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-buy]"); if (b && !b.disabled) { const [k, t] = b.dataset.buy.split("|"); buy(k, +t); return }
    const u = e.target.closest("[data-use]"); if (u) useCard(u.dataset.use)
    if (e.target.closest("[data-buyrevive]")) buyRevive()
    if (e.target.closest("[data-buyslot]")) buySlot()
  })
  if (location.hash === "#tarjetas") location.hash = "#emporio"
  // tarjetas del perfil: al pasar el cursor se ven en grande
  let zoom = null
  const hide = () => { zoom?.remove(); zoom = null }
  const show = el => {
    const card = el.querySelector(".pcard"); if (!card) return
    hide(); zoom = document.createElement("div"); zoom.className = "pc-zoom"; zoom.appendChild(card.cloneNode(true)); document.body.appendChild(zoom)
    const r = el.getBoundingClientRect(), zw = zoom.offsetWidth, zh = zoom.offsetHeight
    let left = r.right + 16, top = r.top + r.height / 2 - zh / 2
    if (left + zw > innerWidth - 8) left = r.left - zw - 16
    if (left < 8) { left = Math.max(8, r.left + r.width / 2 - zw / 2); top = r.top - zh - 12; if (top < 8) top = r.bottom + 12 }
    zoom.style.left = Math.round(left) + "px"; zoom.style.top = Math.round(Math.max(8, Math.min(top, innerHeight - zh - 8))) + "px"
  }
  document.addEventListener("mouseover", e => { const el = e.target.closest(".p-card-mini"); if (el) show(el) })
  document.addEventListener("mouseout", e => { const el = e.target.closest(".p-card-mini"); if (el && !el.contains(e.relatedTarget)) hide() })
  document.addEventListener("focusin", e => { const el = e.target.closest?.(".p-card-mini"); if (el) show(el) })
  document.addEventListener("focusout", e => { if (e.target.closest?.(".p-card-mini")) hide() })
  addEventListener("scroll", hide, { passive: true }); addEventListener("hashchange", hide)
}

// aviso en Home cuando hay cartas de Caos en juego (afectan a todos)
export function emporioNotice() {
  if (!P.RULES.cards_enabled || P.IS_ARCHIVE) return
  const w = Math.max(weekInPlay(), P.WEEK_NOW || 0)
  const used = P.CARD_TABLE.filter(c => c.status === "used" && c.used_week === w && c.card_id).sort((a, b) => (b.category === "chaos") - (a.category === "chaos"))
  if (!used.length) return
  const host = document.querySelector("#page-home .s-body") || document.getElementById("page-home"); if (!host || host.querySelector(".chaos-note")) return
  const n = document.createElement("a"); n.className = "chaos-note"; n.href = "#emporio"
  n.innerHTML = `<span class="label">Cartas en juego · Jornada ${w}</span>${used.map(c => { const d = def(c.card_id), t = teamOf(c.team_id); return `<b>${c.category === "chaos" ? "⚠ " : "🃏 "}${esc(d?.name)}</b><span>${esc(d?.effect)} <i>— la jugó ${esc(t?.n || "?")}</i></span>` }).join("")}`
  host.prepend(n)
}
