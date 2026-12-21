// Avatares de los trainers: un dibujo SVG armado por piezas.
// 50 poses, 50 peinados, 50 prendas de arriba, 50 de abajo, 50 zapatos y 50 accesorios,
// mas color de piel, color de pelo, color de ojos, tipo de nariz y tipo de boca.

const R = Math.PI / 180
const pt = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`
const esc = s => String(s ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]))
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255
  const k = c => Math.max(0, Math.min(255, Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f)))
  return "#" + [k(r), k(g), k(b)].map(v => v.toString(16).padStart(2, "0")).join("") }

// ---------------- colores ----------------
export const SKIN = [["Porcelana", "#fde3cf"], ["Clara", "#f6cfae"], ["Durazno", "#eab48c"], ["Miel", "#d79a6b"], ["Canela", "#b97a4f"], ["Morena", "#94603c"], ["Cacao", "#6e4429"], ["Ébano", "#4a2c1b"]]
export const HAIR_C = [["Negro", "#1d1a1c"], ["Castaño oscuro", "#3b2417"], ["Castaño", "#6b4226"], ["Caramelo", "#9a6334"], ["Rubio", "#e2b45a"], ["Platinado", "#efe6cf"], ["Pelirrojo", "#b5462a"], ["Gris", "#9a9aa2"], ["Azul", "#3f6fd8"], ["Rosa", "#ee6fae"], ["Verde", "#3fae6a"], ["Morado", "#8452d6"]]
export const EYE_C = [["Café", "#5a3620"], ["Avellana", "#8a6a2f"], ["Verde", "#3f8a4e"], ["Azul", "#3a78c9"], ["Gris", "#7d8794"], ["Ámbar", "#c98a1e"], ["Negro", "#1b1b1f"], ["Violeta", "#7d4bc2"], ["Rojo", "#c2343b"], ["Turquesa", "#21a5a5"]]
const PAL = { // colores de ropa
  rojo: "#e2403c", azul: "#2f63d6", verde: "#2f9e5b", amarillo: "#f2c230", negro: "#26262b", blanco: "#f1f1ee", gris: "#8b8f98", morado: "#7d4bc2",
  naranja: "#f07b2a", rosa: "#ec6fa8", turquesa: "#20a6a6", vino: "#7b2236", marino: "#1f2f5e", caqui: "#b8a176", cafe: "#6d4a2f", menta: "#8fd8b5",
  mezclilla: "#3d5f9a", "mezclilla clara": "#7f9fcc", "mezclilla negra": "#3a3d45", oliva: "#6b7a3a"
}
const C = n => PAL[n]

// ---------------- poses (10 de brazos x 5 de piernas) ----------------
// brazos: [hombroIzq, codoIzq, hombroDer, codoDer] en grados desde "colgando"; + hacia afuera
const ARMS = [
  ["Relajado", [8, 0, 8, 0]], ["Saludo", [8, 0, 150, 20]], ["Brazos arriba", [160, 10, 160, 10]], ["Manos en la cintura", [38, -84, 38, -84]],
  ["Brazos cruzados", [25, -120, 25, -120]], ["Victoria", [140, -20, 140, -20]], ["Señalando", [8, 0, 95, 0]], ["Flexionando", [90, 90, 90, 90]],
  ["Pensando", [10, 0, 18, -168]], ["Abrazo abierto", [75, 15, 75, 15]]
]
// piernas: [caderaIzq, rodillaIzq, caderaDer, rodillaDer, subida]
const LEGS = [["De pie", [4, 0, 4, 0, 0]], ["Piernas abiertas", [16, 0, 16, 0, 2]], ["Paso al frente", [-6, 20, 14, -8, 0]], ["Saltando", [18, -40, 18, -40, -14]], ["Rodilla arriba", [4, 0, -40, 95, 0]]]
export const POSES = ARMS.flatMap(([an, a]) => LEGS.map(([ln, l]) => ({ n: `${an} · ${ln}`, a, l })))

// ---------------- ropa ----------------
const TOP_T = [
  ["Playera", "short", ["rojo", "azul", "negro", "blanco", "verde"]],
  ["Playera de rayas", "short", ["marino", "rojo", "negro", "turquesa", "amarillo"]],
  ["Sudadera con capucha", "long", ["gris", "negro", "morado", "vino", "naranja"]],
  ["Jersey deportivo", "short", ["amarillo", "azul", "rojo", "verde", "blanco"]],
  ["Camisa de botones", "long", ["blanco", "azul", "rosa", "caqui", "menta"]],
  ["Chamarra", "long", ["negro", "cafe", "oliva", "marino", "rojo"]],
  ["Tank top", "none", ["blanco", "negro", "rojo", "turquesa", "amarillo"]],
  ["Suéter", "long", ["vino", "verde", "marino", "caqui", "rosa"]],
  ["Kimono", "long", ["negro", "rojo", "marino", "blanco", "morado"]],
  ["Chaleco con playera", "short", ["negro", "caqui", "marino", "vino", "gris"]]
]
export const TOPS = TOP_T.flatMap(([n, sl, cs], ti) => cs.map(c => ({ n: `${n} ${c}`, t: ti, sl, c: C(c) })))
const BOT_T = [["Pantalón", ["negro", "caqui", "gris", "marino", "cafe", "oliva", "blanco", "vino", "azul", "verde"]],
  ["Jeans", ["mezclilla", "mezclilla clara", "mezclilla negra", "negro", "gris", "blanco", "cafe", "marino", "azul", "oliva"]],
  ["Shorts", ["negro", "caqui", "mezclilla", "rojo", "azul", "verde", "gris", "blanco", "naranja", "rosa"]],
  ["Falda", ["negro", "rojo", "marino", "rosa", "morado", "caqui", "blanco", "verde", "mezclilla", "turquesa"]],
  ["Pants deportivo", ["negro", "gris", "azul", "rojo", "verde", "morado", "marino", "vino", "turquesa", "naranja"]]]
export const BOTTOMS = BOT_T.flatMap(([n, cs], ti) => cs.map(c => ({ n: `${n} ${c}`, t: ti, c: C(c) })))
const SHOE_T = [["Tenis", ["blanco", "negro", "rojo", "azul", "verde", "amarillo", "rosa", "gris", "naranja", "morado"]],
  ["Botas", ["cafe", "negro", "caqui", "vino", "gris", "oliva", "blanco", "rojo", "marino", "naranja"]],
  ["Tenis de bota", ["rojo", "negro", "blanco", "azul", "verde", "amarillo", "morado", "turquesa", "gris", "rosa"]],
  ["Zapatos", ["negro", "cafe", "vino", "marino", "gris", "blanco", "caqui", "rojo", "verde", "morado"]],
  ["Sandalias", ["cafe", "negro", "blanco", "rojo", "azul", "verde", "amarillo", "rosa", "turquesa", "naranja"]]]
export const SHOES = SHOE_T.flatMap(([n, cs], ti) => cs.map(c => ({ n: `${n} ${c}`, t: ti, c: C(c) })))
const ACC_T = [["Gorra", ["rojo", "negro"]], ["Gorra al revés", ["azul", "verde"]], ["Gorro de lana", ["vino", "turquesa"]], ["Sombrero vaquero", ["cafe", "negro"]],
  ["Sombrero de copa", ["negro", "morado"]], ["Corona", ["amarillo", "gris"]], ["Diadema", ["rosa", "negro"]], ["Moño en el pelo", ["rojo", "rosa"]],
  ["Lentes redondos", ["negro", "amarillo"]], ["Lentes cuadrados", ["negro", "rojo"]], ["Lentes de sol", ["negro", "naranja"]], ["Parche", ["negro", "rojo"]],
  ["Audífonos", ["negro", "blanco"]], ["Bufanda", ["rojo", "verde"]], ["Collar", ["amarillo", "gris"]], ["Corbata", ["rojo", "marino"]],
  ["Moño de cuello", ["negro", "rojo"]], ["Mochila", ["naranja", "azul"]], ["Banda de sudor", ["blanco", "rojo"]], ["Cubrebocas", ["blanco", "negro"]],
  ["Aretes", ["amarillo", "gris"]], ["Antifaz", ["negro", "morado"]], ["Capa", ["rojo", "morado"]], ["Medalla", ["amarillo", "gris"]], ["Bandana", ["rojo", "azul"]]]
export const ACCS = [{ n: "Sin accesorio", t: -1, c: "#000" }].concat(ACC_T.flatMap(([n, cs], ti) => cs.map(c => ({ n: `${n} ${c}`, t: ti, c: C(c) }))))

// ---------------- peinados (25 cortes x 2: normal y con mechas) ----------------
const HAIR_T = ["Rapado", "Corto", "Corto con fleco", "Raya al lado", "Copete", "Picos", "Mohicano", "Afro", "Afro corto", "Rizado",
  "Chongo alto", "Coleta", "Dos coletas", "Largo lacio", "Largo ondulado", "Melena", "Mullet", "Trenzas", "Rastas", "Calvo",
  "Media melena con fleco", "Fleco de lado", "Bucles cortos", "Cola de caballo alta", "Undercut"]
export const HAIRS = HAIR_T.flatMap((n, i) => [{ n, t: i, hl: false }, { n: i === 19 ? "Calvo con barba" : `${n} con mechas`, t: i, hl: true }])
export const NOSES = ["Punto", "Línea", "Gancho", "Redonda", "Ancha", "Botón", "Triangular", "Curva", "Sombra", "Respingada"]
export const MOUTHS = ["Sonrisa", "Sonrisa grande", "Neutral", "Sorpresa", "Media sonrisa", "Lengua", "Triste", "Seria", "Carcajada", "Colmillo", "Labios", "Silbando"]

export const PARTS = [
  ["pose", "Pose", POSES], ["hair", "Peinado", HAIRS], ["hairC", "Color de pelo", HAIR_C.map(([n]) => ({ n }))], ["skin", "Piel", SKIN.map(([n]) => ({ n }))],
  ["eyes", "Ojos", EYE_C.map(([n]) => ({ n }))], ["nose", "Nariz", NOSES.map(n => ({ n }))], ["mouth", "Boca", MOUTHS.map(n => ({ n }))],
  ["top", "Arriba", TOPS], ["bottom", "Abajo", BOTTOMS], ["shoes", "Zapatos", SHOES], ["acc", "Accesorio", ACCS]
]

// avatar por default distinto para cada equipo (sale de su id)
export function defaultAvatar(seed = "") {
  let h = 2166136261; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 }
  const pick = n => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return h % n }
  return { pose: pick(POSES.length), hair: pick(HAIRS.length), hairC: pick(HAIR_C.length), skin: pick(SKIN.length), eyes: pick(EYE_C.length),
    nose: pick(NOSES.length), mouth: pick(MOUTHS.length), top: pick(TOPS.length), bottom: pick(BOTTOMS.length), shoes: pick(SHOES.length), acc: 0 }
}
export function normAvatar(a, seed) {
  const d = defaultAvatar(seed), o = {}
  for (const [k, , list] of PARTS) { const v = a && Number.isInteger(a[k]) ? a[k] : d[k]; o[k] = Math.max(0, Math.min(list.length - 1, v)) }
  return o
}

// ---------------- dibujo ----------------
const HEAD = { x: 100, y: 62, rx: 29, ry: 32 }
function limb(x, y, a1, l1, a2, l2, side) { // side -1 izq, 1 der
  const d = a => [side * Math.sin(a * R), Math.cos(a * R)]
  const [dx1, dy1] = d(a1), ex = x + dx1 * l1, ey = y + dy1 * l1
  const [dx2, dy2] = d(a1 + a2), hx = ex + dx2 * l2, hy = ey + dy2 * l2
  return { ex, ey, hx, hy }
}
const line = (a, b, c, d, col, w) => `<path d="M${pt(a, b)}L${pt(c, d)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`

function hairBack(t, col) {
  const { x, y } = HEAD
  switch (t) {
    case 7: return `<ellipse cx="${x}" cy="${y - 6}" rx="46" ry="44" fill="${col}"/>`
    case 8: return `<ellipse cx="${x}" cy="${y - 8}" rx="38" ry="38" fill="${col}"/>`
    case 9: return `<ellipse cx="${x}" cy="${y - 4}" rx="40" ry="40" fill="${col}"/>`
    case 11: return `<path d="M${x + 24},${y - 10} q22,6 18,40 q-4,14 -12,10 q6,-22 -10,-34z" fill="${col}"/>`
    case 12: return `<circle cx="${x - 40}" cy="${y + 2}" r="13" fill="${col}"/><circle cx="${x + 40}" cy="${y + 2}" r="13" fill="${col}"/><path d="M${x - 44},${y + 10} q-8,26 4,42 q-2,-24 8,-36z M${x + 44},${y + 10} q8,26 -4,42 q2,-24 -8,-36z" fill="${col}"/>`
    case 13: return `<path d="M${x - 32},${y - 10} q-6,60 -4,100 l72,0 q2,-40 -4,-100z" fill="${col}"/>`
    case 14: return `<path d="M${x - 33},${y - 8} q-14,40 -2,58 q4,22 -6,40 q30,8 38,-4 l6,0 q8,12 38,4 q-10,-18 -6,-40 q12,-18 -2,-58z" fill="${col}"/>`
    case 15: return `<path d="M${x - 33},${y - 8} q-6,30 -2,48 l70,0 q4,-18 -2,-48z" fill="${col}"/>`
    case 16: return `<path d="M${x - 30},${y} q-4,26 4,40 l52,0 q8,-14 4,-40z" fill="${col}"/>`
    case 17: return `<path d="M${x - 30},${y} q-8,30 -6,60 l10,0 q0,-26 4,-50z M${x + 30},${y} q8,30 6,60 l-10,0 q0,-26 -4,-50z" fill="${col}"/>` +
      [0, 1, 2].map(i => `<circle cx="${x - 34}" cy="${y + 22 + i * 14}" r="6" fill="${col}"/><circle cx="${x + 34}" cy="${y + 22 + i * 14}" r="6" fill="${col}"/>`).join("")
    case 18: return [-30, -20, -10, 10, 20, 30].map(dx => `<path d="M${x + dx},${y - 4} q${dx > 0 ? 6 : -6},34 ${dx > 0 ? 2 : -2},62" stroke="${col}" stroke-width="8" stroke-linecap="round" fill="none"/>`).join("")
    case 20: return `<path d="M${x - 32},${y - 6} q-6,22 2,36 l60,0 q8,-14 2,-36z" fill="${col}"/>`
    case 23: return `<path d="M${x + 6},${y - 36} q30,-10 34,20 q4,26 -8,48 q2,-28 -10,-44z" fill="${col}"/>`
    default: return ""
  }
}
function hairFront(t, col, hl) {
  const { x, y, rx, ry } = HEAD, top = y - ry
  const cap = (h = 18) => `<path d="M${x - rx - 1},${y - 2} q-2,-${ry + 8} ${rx + 1},-${ry + 6} q${rx + 3},-2 ${rx + 1},${ry + 6} q-6,-${h} -${rx + 1},-${h + 2} q-${rx - 5},2 -${rx + 1},${h + 2}z" fill="${col}"/>`
  let s = ""
  switch (t) {
    case 0: s = `<path d="M${x - rx},${y - 6} q0,-${ry + 2} ${rx},-${ry + 2} q${rx},0 ${rx},${ry + 2} q-8,-14 -${rx},-16 q-${rx - 8},2 -${rx},16z" fill="${col}" opacity=".55"/>`; break
    case 1: s = cap(16); break
    case 2: s = cap(10) + `<path d="M${x - 26},${y - 18} q12,-14 26,-8 q14,-8 26,8 q-4,-24 -26,-24 q-22,0 -26,24z" fill="${col}"/>`; break
    case 3: s = cap(14) + `<path d="M${x - 28},${y - 14} q10,-26 44,-20 q-16,4 -20,14z" fill="${col}"/>`; break
    case 4: s = cap(16) + `<path d="M${x - 24},${top + 4} q4,-22 30,-20 q20,2 20,16 q-14,-8 -28,-2z" fill="${col}"/>`; break
    case 5: s = cap(14) + [-22, -11, 0, 11, 22].map((dx, i) => `<path d="M${x + dx - 7},${top + 8} l7,-${16 + (i % 2) * 6} l7,${16 + (i % 2) * 6}z" fill="${col}"/>`).join(""); break
    case 6: s = `<path d="M${x - 8},${top + 10} q8,-34 16,0z" fill="${col}"/><path d="M${x - 8},${top + 12} l0,-2 l16,0 l0,2z" fill="${col}"/>` + `<path d="M${x - rx},${y - 6} q2,-${ry} ${rx},-${ry} q${rx},0 ${rx},${ry}" stroke="${col}" stroke-width="2" fill="none" opacity=".4"/>`; break
    case 7: case 8: case 9: s = `<path d="M${x - rx - 2},${y - 4} q0,-${ry + 4} ${rx + 2},-${ry + 4} q${rx + 2},0 ${rx + 2},${ry + 4} q-6,-12 -${rx + 2},-14 q-${rx - 4},2 -${rx + 2},14z" fill="${col}"/>` + (t === 9 ? [-20, -6, 8, 22].map(dx => `<circle cx="${x + dx}" cy="${top + 4}" r="8" fill="${col}"/>`).join("") : ""); break
    case 10: s = cap(14) + `<circle cx="${x}" cy="${top - 10}" r="13" fill="${col}"/>`; break
    case 11: case 13: case 14: case 15: case 16: case 17: case 20: s = cap(t === 20 ? 6 : 12) + (t === 20 || t === 15 ? `<path d="M${x - 28},${y - 16} q14,-10 28,-6 q14,-6 28,6 q-2,-22 -28,-22 q-26,0 -28,22z" fill="${col}"/>` : ""); break
    case 12: s = cap(12); break
    case 18: s = cap(12) + [-20, -8, 4, 16].map(dx => `<circle cx="${x + dx}" cy="${top + 6}" r="5" fill="${shade(col, -0.2)}"/>`).join(""); break
    case 19: s = ""; break
    case 21: s = cap(10) + `<path d="M${x - 30},${y - 10} q20,-26 58,-14 q-6,18 -40,26 q-12,-2 -18,-12z" fill="${col}"/>`; break
    case 22: s = cap(14) + [-24, -12, 0, 12, 24].map(dx => `<circle cx="${x + dx}" cy="${top + 6}" r="8" fill="${col}"/>`).join(""); break
    case 23: s = cap(14); break
    case 24: s = `<path d="M${x - 20},${top + 12} q6,-26 26,-22 q20,2 16,20 q-6,-8 -20,-6 q-14,0 -22,8z" fill="${col}"/>` + `<path d="M${x - rx},${y - 4} q2,-${ry - 4} ${rx},-${ry - 2} q${rx - 2},0 ${rx},${ry - 4}" stroke="${shade(col, 0.25)}" stroke-width="3" fill="none" opacity=".5"/>`; break
  }
  if (hl && t === 19) s += `<path d="M${x - 24},${y + 10} q4,24 24,26 q20,-2 24,-26 q-6,10 -24,10 q-18,0 -24,-10z" fill="${col}" opacity=".9"/>` // calvo con barba
  else if (hl) s += `<path d="M${x - 15},${top - 3} q5,5 3,12" stroke="${shade(col, 0.6)}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M${x - 2},${top - 5} q4,5 2,11" stroke="${shade(col, 0.6)}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M${x + 12},${top - 3} q-3,5 -1,11" stroke="${shade(col, 0.6)}" stroke-width="3.5" stroke-linecap="round" fill="none"/>`
  return s
}
function noseSVG(t, skin) {
  const { x } = HEAD, y = 70, d = shade(skin, -0.32)
  const st = `stroke="${d}" stroke-width="2.2" stroke-linecap="round" fill="none"`
  return [
    `<circle cx="${x}" cy="${y}" r="2" fill="${d}"/>`,
    `<path d="M${x},${y - 7} L${x},${y + 2}" ${st}/>`,
    `<path d="M${x},${y - 8} q5,8 -3,10" ${st}/>`,
    `<ellipse cx="${x}" cy="${y}" rx="5" ry="4" fill="${shade(skin, -0.12)}"/>`,
    `<path d="M${x - 6},${y + 1} q6,5 12,0" ${st}/><circle cx="${x - 4}" cy="${y}" r="1.2" fill="${d}"/><circle cx="${x + 4}" cy="${y}" r="1.2" fill="${d}"/>`,
    `<circle cx="${x}" cy="${y}" r="3.6" fill="${shade(skin, -0.16)}"/>`,
    `<path d="M${x},${y - 6} L${x - 4},${y + 2} L${x + 4},${y + 2}z" fill="${shade(skin, -0.14)}"/>`,
    `<path d="M${x + 1},${y - 8} L${x - 3},${y + 1} L${x + 3},${y + 1}" ${st}/>`,
    `<path d="M${x + 3},${y - 6} q2,6 -3,8" stroke="${shade(skin, -0.2)}" stroke-width="3" stroke-linecap="round" fill="none" opacity=".6"/>`,
    `<path d="M${x - 2},${y - 6} q8,6 -1,8" ${st}/>`
  ][t] || ""
}
function mouthSVG(t) {
  const { x } = HEAD, y = 81, lip = "#7a2e2e", st = `stroke="${lip}" stroke-width="2.4" stroke-linecap="round" fill="none"`
  return [
    `<path d="M${x - 8},${y - 1} q8,7 16,0" ${st}/>`,
    `<path d="M${x - 10},${y - 2} q10,12 20,0z" fill="#5a1f22"/><path d="M${x - 8},${y - 1} l16,0 l-1,2 l-14,0z" fill="#fff"/>`,
    `<path d="M${x - 7},${y} L${x + 7},${y}" ${st}/>`,
    `<ellipse cx="${x}" cy="${y + 1}" rx="4" ry="5" fill="#5a1f22"/>`,
    `<path d="M${x - 7},${y} q9,4 14,-4" ${st}/>`,
    `<path d="M${x - 8},${y - 1} q8,7 16,0" ${st}/><path d="M${x - 3},${y + 2} q3,7 6,0z" fill="#e0607a"/>`,
    `<path d="M${x - 8},${y + 3} q8,-7 16,0" ${st}/>`,
    `<path d="M${x - 6},${y} L${x + 6},${y}" stroke="${lip}" stroke-width="1.6" stroke-linecap="round"/>`,
    `<path d="M${x - 11},${y - 3} q11,16 22,0z" fill="#5a1f22"/><path d="M${x - 5},${y + 5} q5,3 10,0" stroke="#e0607a" stroke-width="3" stroke-linecap="round"/>`,
    `<path d="M${x - 8},${y - 1} q8,7 16,0" ${st}/><path d="M${x + 3},${y + 2} l2,5 l2,-5z" fill="#fff"/>`,
    `<path d="M${x - 8},${y} q4,-4 8,-1 q4,-3 8,1 q-8,7 -16,0z" fill="#c2414e"/>`,
    `<circle cx="${x + 2}" cy="${y + 1}" r="3" fill="none" stroke="${lip}" stroke-width="2.4"/>`
  ][t] || ""
}
function topSVG(o, skin, sh, armsBack) {
  const c = o.c, d = shade(c, -0.22), t = o.t
  const torso = `<path d="M72,110 q28,-8 56,0 l4,40 l-6,42 l-52,0 l-6,-42z" fill="${c}"/>`
  let deco = ""
  if (t === 1) deco = [124, 138, 152, 166, 180].map(y => `<path d="M${y > 170 ? 76 : 73},${y} L${y > 170 ? 124 : 127},${y}" stroke="${shade(c, 0.75)}" stroke-width="5"/>`).join("")
  if (t === 2) deco = `<path d="M84,106 q16,14 32,0 q-4,-12 -16,-12 q-12,0 -16,12z" fill="${d}"/><rect x="84" y="160" width="32" height="16" rx="5" fill="${d}"/><path d="M95,112 l-2,22 M105,112 l2,22" stroke="${shade(c, 0.6)}" stroke-width="2"/>`
  if (t === 3) deco = `<path d="M90,108 L100,124 L110,108" stroke="${shade(c, 0.7)}" stroke-width="4" fill="none"/><text x="100" y="166" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="26" fill="${shade(c, 0.75)}">5</text>`
  if (t === 4) deco = `<path d="M88,106 L100,120 L112,106 L106,104 L100,112 L94,104z" fill="${shade(c, 0.5)}"/>` + [128, 144, 160, 176].map(y => `<circle cx="100" cy="${y}" r="2.2" fill="${d}"/>`).join("") + `<path d="M100,120 L100,190" stroke="${d}" stroke-width="1.2"/>`
  if (t === 5) deco = `<path d="M100,110 L100,192" stroke="${shade(c, 0.45)}" stroke-width="2.5"/><path d="M86,106 L96,122 L100,112 L104,122 L114,106z" fill="${d}"/><path d="M72,182 l56,0 l0,10 l-56,0z" fill="${d}"/>`
  if (t === 6) deco = `<path d="M82,108 q18,22 36,0" fill="${skin}"/>`
  if (t === 7) deco = `<path d="M72,182 l56,0 l0,10 l-56,0z" fill="${d}"/>` + [126, 140, 154].map(y => `<path d="M78,${y} l8,6 l8,-6 l8,6 l8,-6 l8,6 l8,-6" stroke="${shade(c, 0.45)}" stroke-width="2.5" fill="none"/>`).join("")
  if (t === 8) deco = `<path d="M90,106 L112,160 L128,158 L128,112z" fill="${d}"/><path d="M88,106 L110,160" stroke="${shade(c, 0.6)}" stroke-width="5"/><rect x="72" y="158" width="56" height="9" fill="${shade(c, 0.55)}"/>`
  if (t === 9) deco = `<path d="M72,110 q28,-8 56,0 l4,40 l-6,42 l-52,0 l-6,-42z" fill="#f1f1ee"/><path d="M72,110 l14,-2 l6,40 l-4,44 l-14,0 l-6,-42z M128,110 l-14,-2 l-6,40 l4,44 l14,0 l6,-42z" fill="${c}"/><circle cx="83" cy="150" r="1.8" fill="${d}"/><circle cx="83" cy="166" r="1.8" fill="${d}"/>`
  const neck = t === 6 ? "" : t === 2 ? "" : `<path d="M88,108 q12,10 24,0" stroke="${d}" stroke-width="3" fill="none"/>`
  return torso + deco + neck
}
function sleeveCol(o) { return o.t === 9 ? "#f1f1ee" : o.c }
function bottomSVG(o, skin, legs) {
  const c = o.c, d = shade(c, -0.22), t = o.t, W = 15
  const [L, Rr] = legs
  let s = ""
  if (t === 3) { // falda: piernas de piel y falda encima
    s += line(L.x, L.y, L.ex, L.ey, skin, 12) + line(L.ex, L.ey, L.hx, L.hy, skin, 11) + line(Rr.x, Rr.y, Rr.ex, Rr.ey, skin, 12) + line(Rr.ex, Rr.ey, Rr.hx, Rr.hy, skin, 11)
    s += `<path d="M74,186 L126,186 L136,230 L64,230z" fill="${c}"/><path d="M80,230 l6,-40 M94,230 l2,-42 M106,230 l-2,-42 M120,230 l-6,-40" stroke="${d}" stroke-width="1.6"/>`
    return s
  }
  const full = t !== 2
  for (const g of [L, Rr]) {
    s += line(g.x, g.y, g.ex, g.ey, c, W + 2)
    s += full ? line(g.ex, g.ey, g.hx, g.hy, c, W) : line(g.ex, g.ey, g.hx, g.hy, skin, 11)
    if (t === 4) s += `<path d="M${pt(g.x + (g.side * 6), g.y)}L${pt(g.ex + g.side * 6, g.ey)}L${pt(g.hx + g.side * 5, g.hy - 4)}" stroke="#fff" stroke-width="2.4" fill="none" opacity=".85"/>` + line(g.hx, g.hy - 6, g.hx, g.hy - 2, shade(c, -0.35), W)
    if (t === 1) s += `<path d="M${pt(g.ex - 5, g.ey)}l4,3 l5,-2" stroke="${shade(c, 0.4)}" stroke-width="1.5" fill="none"/>`
  }
  s += `<path d="M76,184 L124,184 L126,198 L74,198z" fill="${c}"/><path d="M76,186 L124,186" stroke="${d}" stroke-width="3"/>`
  if (t === 2) s += [L, Rr].map(g => line(g.x + (g.ex - g.x) * 0.92, g.y + (g.ey - g.y) * 0.92, g.ex, g.ey, d, W + 3)).join("")
  return s
}
function shoeSVG(o, g) { // los zapatos se dibujan un poco mas grandes alrededor del pie
  const x = g.hx, y = g.hy + 3
  return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) scale(1.45) translate(${(-x).toFixed(1)},${(-y).toFixed(1)})">${shoeRaw(o, g)}</g>`
}
function shoeRaw(o, g) {
  const c = o.c, d = shade(c, -0.3), t = o.t, x = g.hx, y = g.hy + 3, f = g.side
  const sole = t === 0 || t === 2 ? "#f4f4f2" : t === 4 ? shade(c, -0.4) : "#222"
  let s = ""
  if (t === 1) s += line(x, y - 16, x, y - 2, c, 15)
  if (t === 2) s += line(x, y - 10, x, y - 2, c, 15)
  if (t === 4) { s += `<path d="M${x - 9 + f * 3},${y + 3} q${10 + f * 2},-6 ${18},0 l0,3 l-18,0z" fill="${sole}"/>` + line(x - 6, y - 2, x + 6 + f * 4, y - 2, c, 3) + line(x - 3, y - 6, x + 3 + f * 3, y + 1, c, 3); return s }
  s += `<path d="M${x - 9 + (f > 0 ? 0 : -6)},${y + 4} q0,-12 ${11},-12 q${10},2 ${13},12z" fill="${c}"/>`
  s += `<rect x="${x - 10 + (f > 0 ? 0 : -6)}" y="${y + 3}" width="${25}" height="4" rx="2" fill="${sole}"/>`
  if (t === 0 || t === 2) s += `<path d="M${x - 3 + (f > 0 ? 0 : -6)},${y - 4} l8,0 M${x - 2 + (f > 0 ? 0 : -6)},${y - 1} l8,0" stroke="${t === 0 && c === "#f1f1ee" ? "#999" : "#fff"}" stroke-width="1.5"/>`
  if (t === 3) s += `<path d="M${x - 4 + (f > 0 ? 0 : -6)},${y - 5} q5,-3 10,0" stroke="${shade(c, 0.5)}" stroke-width="1.5" fill="none"/>`
  return s
}
function accSVG(o, back) {
  if (o.t < 0) return ""
  const c = o.c, d = shade(c, -0.3), { x, y, rx, ry } = HEAD, top = y - ry, t = o.t
  if (back) { // detras del cuerpo
    if (t === 22) return `<path d="M74,108 L126,108 L148,250 L52,250z" fill="${c}"/><path d="M74,108 L126,108 L132,140 L68,140z" fill="${d}" opacity=".4"/>`
    if (t === 17) return `<rect x="66" y="116" width="68" height="64" rx="14" fill="${c}"/>`
    return ""
  }
  switch (t) {
    case 0: return `<path d="M${x - rx - 2},${y - 10} q0,-${ry + 6} ${rx + 2},-${ry + 6} q${rx + 2},0 ${rx + 2},${ry + 6}z" fill="${c}"/><path d="M${x + 4},${y - 12} q26,-2 40,6 q-18,4 -40,2z" fill="${d}"/>`
    case 1: return `<path d="M${x - rx - 2},${y - 10} q0,-${ry + 6} ${rx + 2},-${ry + 6} q${rx + 2},0 ${rx + 2},${ry + 6}z" fill="${c}"/><path d="M${x - 4},${y - 12} q-26,-2 -40,6 q18,4 40,2z" fill="${d}"/>`
    case 2: return `<path d="M${x - rx - 2},${y - 6} q0,-${ry + 12} ${rx + 2},-${ry + 12} q${rx + 2},0 ${rx + 2},${ry + 12}z" fill="${c}"/><rect x="${x - rx - 3}" y="${y - 14}" width="${2 * rx + 6}" height="9" rx="4" fill="${d}"/><circle cx="${x}" cy="${top - 14}" r="7" fill="${shade(c, 0.4)}"/>`
    case 3: return `<ellipse cx="${x}" cy="${y - 20}" rx="54" ry="9" fill="${c}"/><path d="M${x - 26},${y - 22} q2,-34 26,-30 q24,-4 26,30z" fill="${c}"/><path d="M${x - 26},${y - 26} q26,6 52,0" stroke="${d}" stroke-width="4" fill="none"/>`
    case 4: return `<ellipse cx="${x}" cy="${y - 22}" rx="42" ry="7" fill="${c}"/><rect x="${x - 22}" y="${top - 34}" width="44" height="40" fill="${c}"/><rect x="${x - 22}" y="${y - 34}" width="44" height="7" fill="#c2343b"/>`
    case 5: return `<path d="M${x - 24},${top + 6} L${x - 26},${top - 16} L${x - 12},${top - 4} L${x},${top - 22} L${x + 12},${top - 4} L${x + 26},${top - 16} L${x + 24},${top + 6}z" fill="${c}" stroke="${d}" stroke-width="2"/><circle cx="${x}" cy="${top - 2}" r="3" fill="#c2343b"/>`
    case 6: return `<path d="M${x - rx - 1},${y - 6} q2,-${ry + 4} ${rx + 1},-${ry + 4} q${rx},0 ${rx + 1},${ry + 4}" stroke="${c}" stroke-width="5" fill="none"/>`
    case 7: return `<path d="M${x + 14},${top + 2} l-12,-8 l0,14z M${x + 14},${top + 2} l12,-8 l0,14z" fill="${c}"/><circle cx="${x + 14}" cy="${top + 2}" r="3.5" fill="${d}"/>`
    case 8: return `<circle cx="88" cy="62" r="8" fill="none" stroke="${c}" stroke-width="2.6"/><circle cx="112" cy="62" r="8" fill="none" stroke="${c}" stroke-width="2.6"/><path d="M96,62 L104,62" stroke="${c}" stroke-width="2.4"/>`
    case 9: return `<rect x="79" y="55" width="18" height="13" rx="2" fill="none" stroke="${c}" stroke-width="3"/><rect x="103" y="55" width="18" height="13" rx="2" fill="none" stroke="${c}" stroke-width="3"/><path d="M97,60 L103,60" stroke="${c}" stroke-width="2.6"/>`
    case 10: return `<path d="M77,56 L97,56 L95,68 q-8,4 -16,0z M103,56 L123,56 L121,68 q-8,4 -16,0z" fill="${c}" opacity=".92"/><path d="M97,58 L103,58" stroke="${c}" stroke-width="3"/><path d="M81,59 l5,0" stroke="#fff" stroke-width="2" opacity=".6"/>`
    case 11: return `<ellipse cx="112" cy="62" rx="9" ry="8" fill="${c}"/><path d="M${x - rx},${y - 18} L${x + rx},${y - 4}" stroke="${c}" stroke-width="2"/>`
    case 12: return `<path d="M${x - rx - 2},${y} q0,-${ry + 10} ${rx + 2},-${ry + 10} q${rx + 2},0 ${rx + 2},${ry + 10}" stroke="${c}" stroke-width="5" fill="none"/><rect x="${x - rx - 9}" y="${y - 10}" width="12" height="22" rx="5" fill="${c}"/><rect x="${x + rx - 3}" y="${y - 10}" width="12" height="22" rx="5" fill="${c}"/>`
    case 13: return `<path d="M76,100 q24,14 48,0 l2,12 q-26,14 -52,0z" fill="${c}"/><path d="M112,108 l6,40 l10,-2 l-6,-38z" fill="${d}"/>`
    case 14: return `<path d="M82,104 q18,30 36,0" stroke="${c}" stroke-width="2.4" fill="none"/><circle cx="100" cy="122" r="5" fill="${c}"/>`
    case 15: return `<path d="M96,108 L104,108 L102,114 L106,150 L100,158 L94,150 L98,114z" fill="${c}"/>`
    case 16: return `<path d="M100,110 l-12,-6 l0,12z M100,110 l12,-6 l0,12z" fill="${c}"/><circle cx="100" cy="110" r="3" fill="${d}"/>`
    case 17: return `<path d="M80,110 L84,180 M120,110 L116,180" stroke="${d}" stroke-width="6" stroke-linecap="round"/>`
    case 18: return `<rect x="${x - rx}" y="${y - 22}" width="${2 * rx}" height="8" rx="3" fill="${c}"/>`
    case 19: return `<path d="M82,72 q18,-6 36,0 l-2,14 q-16,10 -32,0z" fill="${c}"/><path d="M82,74 L72,66 M118,74 L128,66" stroke="${d}" stroke-width="1.5"/>`
    case 20: return `<circle cx="${x - rx + 1}" cy="${y + 10}" r="3.5" fill="${c}"/><circle cx="${x + rx - 1}" cy="${y + 10}" r="3.5" fill="${c}"/>`
    case 21: return `<path d="M76,58 q12,-8 24,2 q12,-10 24,-2 l-2,12 q-10,4 -22,-2 q-12,6 -22,2z" fill="${c}"/><ellipse cx="88" cy="63" rx="4" ry="3" fill="#fff" opacity=".2"/>`
    case 22: return `<path d="M76,106 q24,10 48,0" stroke="${shade(c, -0.3)}" stroke-width="5" fill="none"/>`
    case 23: return `<path d="M94,108 L100,130 L106,108" stroke="#2f63d6" stroke-width="4" fill="none"/><circle cx="100" cy="138" r="9" fill="${c}" stroke="${d}" stroke-width="2"/><path d="M100,133 l2,4 l4,0 l-3,3 l1,4 l-4,-2 l-4,2 l1,-4 l-3,-3 l4,0z" fill="${d}"/>`
    case 24: return `<path d="M${x - rx - 1},${y - 14} q${rx},-16 ${2 * rx + 2},0 l0,8 q-${rx},-12 -${2 * rx + 2},0z" fill="${c}"/><path d="M${x + rx},${y - 10} l12,6 l-4,-12z" fill="${c}"/>`
  }
  return ""
}

// avatar completo; a = indices de PARTS
export function avatarSVG(a, opts = {}) {
  const v = normAvatar(a, opts.seed)
  const skin = SKIN[v.skin][1], hc = HAIR_C[v.hairC][1], ec = EYE_C[v.eyes][1]
  const pose = POSES[v.pose], top = TOPS[v.top], bot = BOTTOMS[v.bottom], shoe = SHOES[v.shoes], acc = ACCS[v.acc], hair = HAIRS[v.hair]
  const [la, lb, ra, rb] = pose.a, [lh, lk, rh, rk, lift] = pose.l
  // piernas
  const LL = Object.assign(limb(90, 190, lh, 44, lk, 42, -1), { x: 90, y: 190, side: -1 }), RL = Object.assign(limb(110, 190, rh, 44, rk, 42, 1), { x: 110, y: 190, side: 1 })
  // brazos
  const LA = limb(73, 114, la, 36, lb, 34, -1), RA = limb(127, 114, ra, 36, rb, 34, 1)
  const slv = top.sl, sc = sleeveCol(top), sd = shade(sc, -0.12)
  const arm = (sx, sy, A) => {
    let s = ""
    if (slv === "none") s += line(sx, sy, A.ex, A.ey, skin, 12) + line(A.ex, A.ey, A.hx, A.hy, skin, 11)
    else if (slv === "short") s += line(sx, sy, A.ex, A.ey, skin, 12) + line(sx, sy, sx + (A.ex - sx) * 0.55, sy + (A.ey - sy) * 0.55, sc, 16) + line(A.ex, A.ey, A.hx, A.hy, skin, 11)
    else s += line(sx, sy, A.ex, A.ey, sc, 15) + line(A.ex, A.ey, A.hx, A.hy, sc, 14) + line(A.ex + (A.hx - A.ex) * 0.86, A.ey + (A.hy - A.ey) * 0.86, A.hx, A.hy, sd, 14)
    return s + `<circle cx="${A.hx.toFixed(1)}" cy="${A.hy.toFixed(1)}" r="7.5" fill="${skin}"/>`
  }
  // un brazo que cruza hacia el cuerpo (cruzados, en la cintura, pensando) va encima de la playera
  const front = (a1, a2) => a1 + a2 < -30
  const face = `<ellipse cx="${HEAD.x}" cy="${HEAD.y}" rx="${HEAD.rx}" ry="${HEAD.ry}" fill="${skin}"/>` +
    `<ellipse cx="${HEAD.x - HEAD.rx + 1}" cy="${HEAD.y + 4}" rx="5" ry="7" fill="${skin}"/><ellipse cx="${HEAD.x + HEAD.rx - 1}" cy="${HEAD.y + 4}" rx="5" ry="7" fill="${skin}"/>` +
    [88, 112].map(ex => `<ellipse cx="${ex}" cy="62" rx="5.6" ry="6.4" fill="#fff"/><circle cx="${ex}" cy="63" r="3.8" fill="${ec}"/><circle cx="${ex}" cy="63" r="1.7" fill="#111"/><circle cx="${ex + 1.4}" cy="61.4" r="1.1" fill="#fff"/>`).join("") +
    `<path d="M82,52 q6,-4 12,-1 M106,51 q6,-3 12,1" stroke="${shade(hc, -0.1)}" stroke-width="2.6" stroke-linecap="round" fill="none"/>` +
    `<ellipse cx="83" cy="74" rx="4.5" ry="2.4" fill="#ff8a8a" opacity=".25"/><ellipse cx="117" cy="74" rx="4.5" ry="2.4" fill="#ff8a8a" opacity=".25"/>` +
    noseSVG(v.nose, skin) + mouthSVG(v.mouth)
  const body =
    accSVG(acc, true) + hairBack(hair.t, hc) +
    bottomSVG(bot, skin, [LL, RL]) + shoeSVG(shoe, LL) + shoeSVG(shoe, RL) +
    (front(la, lb) ? "" : arm(73, 114, LA)) + (front(ra, rb) ? "" : arm(127, 114, RA)) +
    `<rect x="92" y="88" width="16" height="20" rx="6" fill="${shade(skin, -0.08)}"/>` +
    topSVG(top, skin) +
    (front(la, lb) ? arm(73, 114, LA) : "") + (front(ra, rb) ? arm(127, 114, RA) : "") +
    face + hairFront(hair.t, hc, hair.hl) + accSVG(acc, false)
  const vb = opts.bust ? "40 10 120 120" : "-25 -6 250 300"
  const label = opts.title ? `<title>${esc(opts.title)}</title>` : ""
  const size = opts.px ? ` width="${opts.px[0]}" height="${opts.px[1]}" shape-rendering="crispEdges"` : ""
  return `<svg class="av-svg" viewBox="${vb}"${size} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(opts.title || "Avatar")}">${label}<g transform="translate(0,${lift})">${body}</g></svg>`
}

// ---------------- pixel art ----------------
// el dibujo se rasteriza a baja resolucion sin suavizado, se le pone contorno oscuro de 1 pixel
// y se muestra agrandado con los pixeles marcados (como los sprites de entrenadores)
const PX_FULL = [80, 96], PX_BUST = [44, 44]
const PX_CACHE = new Map(), PX_Q = new Map()
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
let pxBusy = false
function pxRender(key, v, bust) {
  return new Promise(res => {
    const [W, H] = bust ? PX_BUST : PX_FULL
    const img = new Image()
    img.onload = () => {
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H
      const g = cv.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, W, H)
      const d = g.getImageData(0, 0, W, H), a = d.data, solid = new Uint8Array(W * H)
      for (let i = 0; i < W * H; i++) { if (a[i * 4 + 3] >= 110) { solid[i] = 1; a[i * 4 + 3] = 255 } else a[i * 4 + 3] = 0 }
      // contorno exterior: cada pixel vacio junto a uno lleno toma el color del vecino muy oscurecido
      const out = new Uint8ClampedArray(a)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (solid[i]) continue
        const nb = [x > 0 && i - 1, x < W - 1 && i + 1, y > 0 && i - W, y < H - 1 && i + W].find(j => j !== false && solid[j])
        if (nb === undefined || nb === false) continue
        out[i * 4] = a[nb * 4] * 0.28; out[i * 4 + 1] = a[nb * 4 + 1] * 0.24; out[i * 4 + 2] = a[nb * 4 + 2] * 0.3 + 12; out[i * 4 + 3] = 255
      }
      // contorno interior suave entre zonas de color muy distinto (pelo/cara, ropa/piel)
      const lum = j => a[j * 4] * 0.3 + a[j * 4 + 1] * 0.59 + a[j * 4 + 2] * 0.11
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
        const i = y * W + x; if (!solid[i]) continue
        for (const j of [i + 1, i + W]) {
          if (!solid[j]) continue
          const di = Math.abs(a[i * 4] - a[j * 4]) + Math.abs(a[i * 4 + 1] - a[j * 4 + 1]) + Math.abs(a[i * 4 + 2] - a[j * 4 + 2])
          if (di > 170) { const k = lum(i) < lum(j) ? i : j; out[k * 4] *= 0.62; out[k * 4 + 1] *= 0.62; out[k * 4 + 2] *= 0.66 }
        }
      }
      d.data.set(out); g.putImageData(d, 0, 0)
      const url = cv.toDataURL("image/png"); PX_CACHE.set(key, url); res(url)
    }
    img.onerror = () => res(null)
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(avatarSVG(v, { bust, px: [W, H] }))
  })
}
async function pxFlush() {
  if (pxBusy) return; pxBusy = true
  while (PX_Q.size) {
    const [key, { v, bust }] = PX_Q.entries().next().value; PX_Q.delete(key)
    const url = PX_CACHE.get(key) || await pxRender(key, v, bust)
    if (url) document.querySelectorAll(`img.av-px[data-avk="${key}"]`).forEach(im => { im.src = url })
  }
  pxBusy = false
}
const pxKey = (v, bust) => (bust ? "b" : "f") + PARTS.map(([k]) => v[k]).join(".")
export function avatarImg(a, opts = {}) {
  const v = normAvatar(a, opts.seed), bust = !!opts.bust, key = pxKey(v, bust), src = PX_CACHE.get(key)
  if (!src) { PX_Q.set(key, { v, bust }); setTimeout(pxFlush, 0) }
  return `<img class="av-px ${bust ? "bust" : ""}" data-avk="${key}" src="${src || BLANK}" alt="${esc(opts.title || "Avatar")}" draggable="false">`
}

// ---------------- editor ----------------
// cada categoria de 50 se elige en dos pasos: estilo y luego color (o variante)
const COLORS = { // nombre de color -> hex, para las muestras
  ...PAL }
const SPLIT = {
  pose: { a: ARMS.map(([n]) => n), b: LEGS.map(([n]) => n), la: "Brazos", lb: "Piernas", idx: (x, y) => x * LEGS.length + y, of: i => [Math.floor(i / LEGS.length), i % LEGS.length] },
  hair: { a: HAIR_T, b: t => t === 19 ? ["Normal", "Con barba"] : ["Normal", "Con mechas"], la: "Corte", lb: "Variante", idx: (x, y) => x * 2 + y, of: i => [Math.floor(i / 2), i % 2] },
  top: { a: TOP_T.map(([n]) => n), b: t => TOP_T[t][2], la: "Prenda", lb: "Color", idx: (x, y) => x * 5 + y, of: i => [Math.floor(i / 5), i % 5] },
  bottom: { a: BOT_T.map(([n]) => n), b: t => BOT_T[t][1], la: "Prenda", lb: "Color", idx: (x, y) => x * 10 + y, of: i => [Math.floor(i / 10), i % 10] },
  shoes: { a: SHOE_T.map(([n]) => n), b: t => SHOE_T[t][1], la: "Tipo", lb: "Color", idx: (x, y) => x * 10 + y, of: i => [Math.floor(i / 10), i % 10] },
  acc: { a: ["Sin accesorio"].concat(ACC_T.map(([n]) => n)), b: t => t === 0 ? [] : ACC_T[t - 1][1], la: "Accesorio", lb: "Color", idx: (x, y) => x === 0 ? 0 : 1 + (x - 1) * 2 + y, of: i => i === 0 ? [0, 0] : [1 + Math.floor((i - 1) / 2), (i - 1) % 2] }
}
const SW = { hairC: HAIR_C, skin: SKIN, eyes: EYE_C }
const GROUPS = [["Cuerpo", ["pose", "skin"]], ["Cabeza", ["hair", "hairC", "eyes", "nose", "mouth"]], ["Ropa", ["top", "bottom", "shoes"]], ["Extra", ["acc"]]]
const THUMB_BUST = new Set(["hair", "nose", "mouth"])
export function openAvatarEditor({ modal, current, seed, name, onSave }) {
  const start = normAvatar(current, seed)
  let cur = { ...start }, open = "pose"
  const part = k => PARTS.find(p => p[0] === k)
  const m = modal(`<div class="av-ed"><div class="av-ed-top"><div><div class="label">Tu avatar</div><h2>${esc(name || "Tu trainer")}</h2></div>
      <div class="av-ed-acts"><button type="button" class="btn ghost sm" id="avRand">🎲 Aleatorio</button><button type="button" class="btn ghost sm" id="avUndo">↺ Deshacer</button><button type="button" class="btn sm" id="avSave">Guardar</button></div></div>
    <div class="av-ed-body"><div class="av-stage"><div class="av-big" id="avBig"></div><span id="avMsg" class="av-msg"></span></div>
      <div class="av-panel"><div class="av-rows" id="avRows"></div><div class="av-detail" id="avDetail"></div></div></div></div>`)
  const el = m.el
  const draw = () => { el.querySelector("#avBig").innerHTML = avatarImg(cur, { title: name }) }
  const rows = () => {
    el.querySelector("#avRows").innerHTML = GROUPS.map(([g, ks]) => `<div class="av-grp"><span class="label">${g}</span>${ks.map(k => { const [, l, list] = part(k)
      return `<div class="av-row ${open === k ? "open" : ""}"><button type="button" class="av-arr" data-step="${k}|-1" aria-label="${l} anterior">◀</button>
        <button type="button" class="av-cur" data-open="${k}" aria-expanded="${open === k}"><small>${l}</small><b>${esc(list[cur[k]].n)}</b></button>
        <button type="button" class="av-arr" data-step="${k}|1" aria-label="${l} siguiente">▶</button></div>` }).join("")}</div>`).join("")
  }
  const thumb = (k, v) => avatarImg({ ...cur, [k]: v }, { bust: THUMB_BUST.has(k) })
  const detail = () => {
    const k = open, [, l, list] = part(k), box = el.querySelector("#avDetail")
    if (SW[k]) { box.innerHTML = `<h3>${l}</h3><div class="av-sw">${SW[k].map(([n, c], i) => `<button type="button" class="${cur[k] === i ? "on" : ""}" data-pick="${k}|${i}" title="${esc(n)}"><i style="background:${c}"></i><span>${esc(n)}</span></button>`).join("")}</div>`; return }
    const sp = SPLIT[k]
    if (!sp) { box.innerHTML = `<h3>${l}</h3><div class="av-grid">${list.map((o, i) => `<button type="button" class="${cur[k] === i ? "on" : ""}" data-pick="${k}|${i}">${thumb(k, i)}<span>${esc(o.n)}</span></button>`).join("")}</div>`; return }
    const [x, y] = sp.of(cur[k]), bs = typeof sp.b === "function" ? sp.b(x) : sp.b
    box.innerHTML = `<h3>${l}</h3><span class="label">${sp.la}</span><div class="av-grid">${sp.a.map((n, i) => { const yy = Math.min(y, Math.max(0, (typeof sp.b === "function" ? sp.b(i) : sp.b).length - 1))
        return `<button type="button" class="${x === i ? "on" : ""}" data-pick="${k}|${sp.idx(i, yy)}">${thumb(k, sp.idx(i, yy))}<span>${esc(n)}</span></button>` }).join("")}</div>
      ${bs.length ? `<span class="label">${sp.lb}</span><div class="av-sw">${bs.map((b, j) => { const hex = COLORS[b]
        return `<button type="button" class="${y === j ? "on" : ""}" data-pick="${k}|${sp.idx(x, j)}">${hex ? `<i style="background:${hex}"></i>` : ""}<span>${esc(b)}</span></button>` }).join("")}</div>` : ""}`
  }
  const all = () => { draw(); rows(); detail() }
  el.addEventListener("click", e => {
    const st = e.target.closest("[data-step]"); if (st) { const [k, d] = st.dataset.step.split("|"), n = part(k)[2].length; cur = { ...cur, [k]: (cur[k] + +d + n) % n }; open = k; all(); return }
    const op = e.target.closest("[data-open]"); if (op) { open = op.dataset.open; rows(); detail(); if (window.innerWidth < 1100) el.querySelector("#avDetail").scrollIntoView({ behavior: "smooth", block: "start" }); return }
    const pk = e.target.closest("[data-pick]"); if (pk) { const [k, v] = pk.dataset.pick.split("|"); cur = { ...cur, [k]: +v }; all() }
  })
  el.querySelector("#avRand").onclick = () => { cur = { ...defaultAvatar(Math.random().toString(36)), acc: Math.floor(Math.random() * ACCS.length) }; all() }
  el.querySelector("#avUndo").onclick = () => { cur = { ...start }; all() }
  el.querySelector("#avSave").onclick = async () => {
    const msg = el.querySelector("#avMsg"); msg.className = "av-msg"; msg.textContent = "Guardando…"
    try { await onSave(cur); m.close() } catch (err) { msg.className = "av-msg msg-err"; msg.textContent = err.message || String(err) }
  }
  all()
  return m
}
