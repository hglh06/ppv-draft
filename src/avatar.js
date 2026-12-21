// Avatares de los trainers: sprite en pixel art estilo entrenador de GBA (diseño original).
// 50 poses, 50 peinados, 50 prendas de arriba, 50 de abajo, 50 zapatos y 50 accesorios,
// mas piel, color de pelo, color de ojos, nariz y boca.
import { esc, hex, mix, LIGHT, SHADOW, LINE, W, H, CX, HY, Px } from "./avatar_px.js"

// ---------------- colores ----------------
export const SKIN = [["Porcelana", "#fde3cf"], ["Clara", "#f8d2b2"], ["Durazno", "#efb88f"], ["Miel", "#d99c6c"], ["Canela", "#bb7c4f"], ["Morena", "#95603b"], ["Cacao", "#704429"], ["Ébano", "#4c2c1b"]]
export const HAIR_C = [["Negro", "#2a2430"], ["Castaño oscuro", "#4a2c1c"], ["Castaño", "#7a4a2a"], ["Caramelo", "#a86a36"], ["Rubio", "#e8bd5a"], ["Platinado", "#eee6cc"], ["Pelirrojo", "#c04a28"], ["Gris", "#9c9ca6"], ["Azul", "#4070d8"], ["Rosa", "#ee72b0"], ["Verde", "#40b070"], ["Morado", "#8a56d8"]]
export const EYE_C = [["Café", "#5a3620"], ["Avellana", "#8a6a2f"], ["Verde", "#3f8a4e"], ["Azul", "#3a78c9"], ["Gris", "#7d8794"], ["Ámbar", "#c98a1e"], ["Negro", "#2a2a30"], ["Violeta", "#7d4bc2"], ["Rojo", "#c2343b"], ["Turquesa", "#21a5a5"]]
const PAL = {
  rojo: "#e04a40", azul: "#3a6ad8", verde: "#36a05e", amarillo: "#f2c83a", negro: "#3a3a44", blanco: "#f0f0ea", gris: "#8e929c", morado: "#8050c8",
  naranja: "#f08034", rosa: "#ee78ae", turquesa: "#28aaa8", vino: "#86283e", marino: "#2c3c70", caqui: "#c2aa7c", cafe: "#7a5234", menta: "#90dab8",
  mezclilla: "#4a6eaa", "mezclilla clara": "#86a8d6", "mezclilla negra": "#44485a", oliva: "#728040"
}
const C = n => PAL[n]

// ---------------- poses (10 de brazos x 5 de piernas) ----------------
// brazos: [hombroIzq, codoIzq, hombroDer, codoDer, manoIzqEscondida, manoDerEscondida]; 0 = colgando, + hacia afuera
const ARMS = [
  ["Relajado", [6, 4, 6, 4]], ["Saludo", [6, 4, 160, 18]], ["Brazos arriba", [165, 8, 165, 8]], ["Manos en la cintura", [42, -88, 42, -88]],
  ["Brazos cruzados", [26, -124, 26, -124]], ["Victoria", [138, -26, 138, -26]], ["Señalando", [6, 4, 92, 0]], ["Flexionando", [88, 92, 88, 92]],
  ["Mano al frente", [6, 4, 40, 64]], ["Manos en los bolsillos", [8, -14, 8, -14, 1, 1]]
]
// piernas: [caderaIzq, rodillaIzq, caderaDer, rodillaDer, subida]
const LEGS = [["De pie", [3, 0, 3, 0, 0]], ["Piernas abiertas", [11, -2, 11, -2, 1]], ["Paso al frente", [-3, 10, 9, -5, 0]], ["Saltando", [14, -34, 14, -34, -6]], ["Rodilla arriba", [3, 0, -30, 80, 0]]]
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
  ["Chaleco con camisa", "long", ["negro", "caqui", "marino", "vino", "gris"]]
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
const ACC_T = [["Gorra", ["azul", "negro"]], ["Gorra al revés", ["verde", "naranja"]], ["Gorro de lana", ["vino", "turquesa"]], ["Sombrero vaquero", ["cafe", "negro"]],
  ["Sombrero de copa", ["negro", "morado"]], ["Corona", ["amarillo", "gris"]], ["Diadema", ["rosa", "negro"]], ["Moño en el pelo", ["rojo", "rosa"]],
  ["Lentes redondos", ["negro", "amarillo"]], ["Lentes cuadrados", ["negro", "rojo"]], ["Lentes de sol", ["negro", "naranja"]], ["Parche", ["negro", "rojo"]],
  ["Audífonos", ["negro", "blanco"]], ["Bufanda", ["rojo", "verde"]], ["Collar", ["amarillo", "gris"]], ["Corbata", ["rojo", "marino"]],
  ["Moño de cuello", ["negro", "rojo"]], ["Mochila", ["naranja", "azul"]], ["Banda de sudor", ["blanco", "rojo"]], ["Cubrebocas", ["blanco", "negro"]],
  ["Aretes", ["amarillo", "gris"]], ["Antifaz", ["negro", "morado"]], ["Capa", ["rojo", "morado"]], ["Medalla", ["amarillo", "gris"]], ["Bandana", ["rojo", "azul"]]]
export const ACCS = [{ n: "Sin accesorio", t: -1, c: "#000000" }].concat(ACC_T.flatMap(([n, cs], ti) => cs.map(c => ({ n: `${n} ${c}`, t: ti, c: C(c) }))))

// ---------------- peinados (25 cortes x 2) ----------------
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

// ---------------- piezas ----------------
const dir = (deg, side) => [side * Math.sin(deg * Math.PI / 180), Math.cos(deg * Math.PI / 180)]
function seg(x, y, a1, l1, a2, l2, side) { const [dx, dy] = dir(a1, side), ex = x + dx * l1, ey = y + dy * l1, [fx, fy] = dir(a1 + a2, side); return { x, y, ex, ey, hx: ex + fx * l2, hy: ey + fy * l2 } }

function hairBack(P, t, hc) {
  const id = P.part()
  switch (t) {
    case 7: P.ell(CX, HY - 3, 13, 12, id, hc); break
    case 8: P.ell(CX, HY - 2, 10.5, 10.5, id, hc); break
    case 9: P.ell(CX, HY - 1, 10.5, 10.5, id, hc); break
    case 11: P.cap(CX + 6, HY - 3, CX + 11, HY + 15, 3, id, hc); break
    case 12: P.ell(CX - 11, HY + 1, 3.5, 3.5, id, hc); P.cap(CX - 12, HY + 3, CX - 13, HY + 17, 2.6, id, hc); P.ell(CX + 11, HY + 1, 3.5, 3.5, id, hc); P.cap(CX + 12, HY + 3, CX + 13, HY + 17, 2.6, id, hc); break
    case 13: P.rect(CX - 10, HY - 3, 21, 25, id, hc); P.ell(CX, HY - 2, 10, 10, id, hc); break
    case 14: P.poly([[CX - 10, HY - 4], [CX + 11, HY - 4], [CX + 13, HY + 8], [CX + 11, HY + 15], [CX + 13, HY + 23], [CX - 12, HY + 23], [CX - 10, HY + 15], [CX - 12, HY + 8]], id, hc); break
    case 15: P.rect(CX - 10, HY - 3, 21, 13, id, hc); break
    case 16: P.rect(CX - 7, HY + 2, 15, 12, id, hc); break
    case 17: for (let i = 0; i < 6; i++) { P.ell(CX - 10, HY + 6 + i * 4, 2.2, 2.2, id, hc); P.ell(CX + 10, HY + 6 + i * 4, 2.2, 2.2, id, hc) } break
    case 18: for (const dx of [-9, -6, -3, 3, 6, 9]) P.cap(CX + dx, HY - 2, CX + dx * 1.15, HY + 19, 1.6, id, hc); break
    case 20: P.rect(CX - 10, HY - 3, 21, 15, id, hc); break
    case 23: P.cap(CX + 3, HY - 11, CX + 11, HY + 13, 3, id, hc); P.ell(CX + 3, HY - 11, 3, 3, id, hc); break
  }
}
function hairFront(P, t, hc, hl) {
  if (t === 19) { if (hl) { const b = P.part(); P.ell(CX, HY + 6, 7, 4.5, b, hc, (x, y) => y >= HY + 4) } return }
  const id = P.part(), capTo = (yMax, bangs = true) => { P.ell(CX, HY - 1, 9, 9.5, id, hc, (x, y) => y <= yMax)
    if (bangs) for (const bx of [-7, -3, 1, 5]) P.poly([[CX + bx - 1, yMax], [CX + bx + 3, yMax], [CX + bx + 1, yMax + 3]], id, hc) }
  switch (t) {
    case 0: capTo(HY - 5, false); break
    case 1: capTo(HY - 4); P.rect(CX - 9, HY - 4, 2, 5, id, hc); P.rect(CX + 8, HY - 4, 2, 5, id, hc); break
    case 2: capTo(HY - 4); P.poly([[CX - 9, HY - 5], [CX + 9, HY - 5], [CX + 8, HY - 1], [CX + 4, HY - 3], [CX, HY - 1], [CX - 4, HY - 3], [CX - 8, HY - 1]], id, hc); break
    case 3: capTo(HY - 4); P.poly([[CX - 9, HY - 4], [CX + 4, HY - 7], [CX + 9, HY - 3], [CX - 2, HY - 3], [CX - 8, HY]], id, hc); break
    case 4: capTo(HY - 4); P.ell(CX - 1, HY - 10, 8, 4, id, hc); break
    case 5: capTo(HY - 4)
      ;[[-9, -2, -14, -6], [-6, -8, -9, -15], [-1, -9, 1, -17], [5, -8, 9, -15], [9, -3, 14, -7]].forEach(([a, b, c2, d]) => P.poly([[CX + a - 3, HY + b + 2], [CX + c2, HY + d], [CX + a + 3, HY + b + 2]], id, hc))
      P.poly([[CX - 9, HY - 5], [CX - 3, HY - 1], [CX + 1, HY - 5], [CX + 5, HY - 1], [CX + 9, HY - 5]], id, hc); break
    case 6: P.ell(CX, HY - 1, 9, 9.5, id, hc, (x, y) => y <= HY - 6 && Math.abs(x - CX) <= 2); P.poly([[CX - 3, HY - 8], [CX, HY - 18], [CX + 3, HY - 8]], id, hc); break
    case 7: case 8: case 9: capTo(HY - 4); if (t === 9) for (const dx of [-7, -3, 1, 5]) P.ell(CX + dx, HY - 6, 2.5, 2.5, id, hc); break
    case 10: capTo(HY - 4); P.ell(CX, HY - 13, 4.5, 4, id, hc); break
    case 13: case 14: capTo(HY - 4); P.rect(CX - 10, HY - 4, 3, 10, id, hc); P.rect(CX + 8, HY - 4, 3, 10, id, hc); break
    case 15: case 20: capTo(HY - 4); P.rect(CX - 9, HY - 5, 19, 4, id, hc); P.rect(CX - 10, HY - 4, 3, 9, id, hc); P.rect(CX + 8, HY - 4, 3, 9, id, hc); break
    case 21: capTo(HY - 4); P.poly([[CX - 9, HY - 5], [CX + 9, HY - 6], [CX + 2, HY + 1], [CX - 5, HY + 2]], id, hc); break
    case 22: capTo(HY - 5, false); for (const dx of [-8, -4, 0, 4, 8]) P.ell(CX + dx, HY - 7, 2.6, 2.6, id, hc); P.ell(CX - 9, HY - 2, 2, 2.5, id, hc); P.ell(CX + 9, HY - 2, 2, 2.5, id, hc); break
    case 24: P.ell(CX + 1, HY - 8, 8.5, 4.5, id, hc); P.ell(CX, HY - 1, 9, 9.5, id, hc, (x, y) => y <= HY - 5); break
    default: capTo(HY - 4)
  }
  if (hl) { const lc = mix(hc, [255, 248, 220], 0.62); for (const [x, y] of [[CX - 6, HY - 7], [CX - 5, HY - 8], [CX - 5, HY - 6], [CX - 4, HY - 7], [CX - 4, HY - 5], [CX - 1, HY - 9], [CX, HY - 8], [CX, HY - 6], [CX + 1, HY - 7], [CX + 3, HY - 8], [CX + 4, HY - 7], [CX + 4, HY - 5], [CX + 5, HY - 6]]) P.dot(x, y, lc, id) }
}
function face(P, v, head) {
  const skin = hex(SKIN[v.skin][1]), ec = hex(EYE_C[v.eyes][1]), dark = [40, 26, 34], white = [250, 250, 248], brow = LINE(hex(HAIR_C[v.hairC][1]))
  for (const ex of [CX - 4, CX + 3]) { P.dot(ex, HY, dark, head); P.dot(ex + 1, HY, dark, head); P.dot(ex, HY + 1, white, head); P.dot(ex + 1, HY + 1, ec, head); P.dot(ex, HY + 2, ec, head); P.dot(ex + 1, HY + 2, dark, head) }
  P.hline(CX - 5, CX - 3, HY - 2, brow, head); P.hline(CX + 3, CX + 5, HY - 2, brow, head)
  const sd = SHADOW(SHADOW(skin)), mt = [150, 60, 64], n = v.nose
  const nose = [[[0, 4]], [[0, 3], [0, 4]], [[0, 3], [1, 4]], [[0, 4], [-1, 4], [1, 4]], [[-1, 4], [1, 4]], [[0, 4]], [[0, 3], [-1, 4], [1, 4]], [[1, 3], [0, 4]], [[1, 3], [1, 4]], [[0, 3], [-1, 4]]][n] || [[0, 4]]
  nose.forEach(([dx, dy]) => P.dot(CX + dx, HY + dy, n === 5 ? SHADOW(skin) : sd, head))
  const y = HY + 6
  const M = [[[-1, 0], [0, 1], [1, 1], [2, 0]], [[-2, 0], [-1, 1], [0, 1], [1, 1], [2, 0], [-1, 0], [0, 0], [1, 0]], [[-1, 0], [0, 0], [1, 0]], [[0, 0], [0, 1], [1, 0], [1, 1]], [[-1, 0], [0, 0], [1, 0], [2, -1]],
    [[-1, 0], [0, 0], [1, 0], [2, 0], [0, 1], [1, 1]], [[-1, 1], [0, 0], [1, 0], [2, 1]], [[0, 0], [1, 0]], [[-2, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [-1, 0], [0, 0], [1, 0]], [[-1, 0], [0, 0], [1, 0], [1, 1]], [[-1, 0], [0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]]][v.mouth] || [[0, 0]]
  M.forEach(([dx, dy]) => P.dot(CX + dx, y + dy, mt, head))
  if (v.mouth === 1) [-1, 0, 1].forEach(dx => P.dot(CX + dx, y, white, head))
  if (v.mouth === 5) P.dot(CX, y + 1, [230, 110, 130], head)
  if (v.mouth === 9) P.dot(CX + 1, y + 1, white, head)
  if (v.mouth === 11) P.dot(CX, y, [70, 30, 30], head)
  if (v.mouth === 8 || v.mouth === 3) P.dot(CX, y + 1, [90, 30, 36], head)
  P.dot(CX - 6, HY + 4, mix(skin, [240, 120, 120], 0.35), head); P.dot(CX + 6, HY + 4, mix(skin, [240, 120, 120], 0.35), head)
}
const DIGIT = ["111", "100", "111", "001", "111"]
function topDeco(P, o, skin, T) {
  const c = hex(o.c), t = o.t, dk = LINE(c), wh = hex("#f0f0ea"), lt = mix(c, [255, 255, 250], 0.7)
  if (t === 1) for (let y = 30; y <= 46; y += 3) P.hline(28, 52, y, lt, T)
  if (t === 2) { for (let x = 34; x < 47; x++) for (let y = 40; y < 44; y++) P.dot(x, y, SHADOW(c), T); P.hline(34, 46, 40, dk, T); P.vline(38, 28, 33, wh, T); P.vline(42, 28, 33, wh, T) }
  if (t === 3) { DIGIT.forEach((r, yy) => [...r].forEach((b, xx) => { if (b === "1") P.dot(39 + xx, 33 + yy, lt, T) })); P.vline(30, 30, 46, lt, T); P.vline(50, 30, 46, lt, T); for (let k = 0; k < 3; k++) { P.dot(38 + k, 27 + k, dk, T); P.dot(42 - k, 27 + k, dk, T) } }
  if (t === 4) { for (const [x, y] of [[36, 26], [37, 27], [38, 28], [44, 26], [43, 27], [42, 28]]) P.dot(x, y, wh, T); P.vline(40, 28, 47, SHADOW(c), T); for (let y = 31; y <= 46; y += 4) P.dot(41, y, dk, T) }
  if (t === 5) { for (let y = 27; y <= 47; y++) { P.dot(39, y, hex("#3a3a44"), T); P.dot(40, y, hex("#cfcfd6"), T); P.dot(41, y, hex("#3a3a44"), T) } for (const [x, y] of [[36, 26], [37, 27], [44, 26], [43, 27]]) P.dot(x, y, LIGHT(c), T); P.hline(30, 50, 47, SHADOW(c), T) }
  if (t === 6) { for (let y = 26; y <= 28; y++) { P.hline(29, 32, y, skin, T); P.hline(48, 51, y, skin, T) } P.hline(36, 44, 26, skin, T); P.hline(37, 43, 27, skin, T) }
  if (t === 7) { for (const y0 of [32, 37, 42]) for (let x = 29; x <= 51; x++) P.dot(x, y0 + ((x % 4) < 2 ? 0 : 1), mix(c, [255, 255, 255], 0.5), T); P.hline(30, 50, 47, SHADOW(c), T) }
  if (t === 8) { for (let k = 0; k < 14; k++) { P.dot(36 + k, 27 + k, dk, T); P.dot(37 + k, 27 + k, LIGHT(c), T) } P.hline(29, 51, 41, mix(c, [255, 255, 255], 0.55), T); P.hline(29, 51, 42, mix(c, [255, 255, 255], 0.55), T) }
  if (t === 9) { for (let y = 27; y <= 47; y++) for (let x = 37; x <= 43; x++) P.dot(x, y, wh, T); P.vline(37, 27, 47, dk, T); P.vline(43, 27, 47, dk, T); for (let y = 31; y <= 45; y += 4) P.dot(40, y, hex("#9a9aa2"), T) }
}

// ---------------- sprite completo ----------------
function render(v) {
  const P = new Px()
  const skin = hex(SKIN[v.skin][1]), hc = hex(HAIR_C[v.hairC][1])
  const pose = POSES[v.pose], top = TOPS[v.top], bot = BOTTOMS[v.bottom], shoe = SHOES[v.shoes], acc = ACCS[v.acc], hair = HAIRS[v.hair]
  const [la, lb, ra, rb, hideL, hideR] = pose.a, [lh, lk, rh, rk, lift] = pose.l
  P.oy = lift + 8
  const tc = hex(top.c), sc = top.t === 9 ? hex("#f0f0ea") : tc, bc = hex(bot.c), shc = hex(shoe.c), ac = hex(acc.c)
  if (acc.t === 22) P.poly([[31, 26], [49, 26], [57, 80], [23, 80]], P.part(), ac)
  if (acc.t === 17) P.rect(29, 29, 22, 18, P.part(), ac)
  if (top.t === 2) P.ell(CX, 25, 9, 4, P.part(), tc)
  hairBack(P, hair.t, hc)
  // piernas y zapatos
  const legs = [[seg(36, 51, lh, 17, lk, 17, -1), -1], [seg(44, 51, rh, 17, rk, 17, 1), 1]]
  for (const [g, s] of legs) {
    const id = P.part()
    P.cap(g.x, g.y, g.ex, g.ey, 3.4, id, bot.t === 3 ? skin : bc)
    P.cap(g.ex, g.ey, g.hx, g.hy, 3.0, id, bot.t === 2 || bot.t === 3 ? skin : bc)
    if (bot.t === 2) { P.cap(g.x, g.y, g.ex, g.ey, 3.6, id, bc); P.hline(Math.round(g.ex - 3), Math.round(g.ex + 3), Math.round(g.ey), LINE(bc), id) }
    if (bot.t === 1) { P.dot(g.ex + s, g.ey, LIGHT(bc), id); P.dot(g.ex, g.ey + 1, LIGHT(bc), id); P.dot(g.ex - s, g.ey - 4, LIGHT(bc), id) }
    if (bot.t === 4) for (let k = 0; k <= 12; k++) { const tt = k / 12; P.dot(g.x + (g.ex - g.x) * tt + s * 2.6, g.y + (g.ey - g.y) * tt, [240, 240, 236], id); P.dot(g.ex + (g.hx - g.ex) * tt + s * 2.2, g.ey + (g.hy - g.ey) * tt, [240, 240, 236], id) }
    if (bot.t === 0 || bot.t === 1 || bot.t === 4) P.hline(Math.round(g.hx - 3), Math.round(g.hx + 3), Math.round(g.hy), SHADOW(bc), id)
    const sid = P.part(), fx = g.hx + s * 0.8, fy = g.hy + 2
    if (shoe.t === 4) { P.ell(fx, fy, 3.6, 1.6, sid, skin); P.hline(Math.round(fx - 3), Math.round(fx + 3), Math.round(fy - 1), shc, sid); P.dot(fx, fy, shc, sid); P.rect(Math.round(fx - 4), Math.round(fy + 2), 9, 1, P.part(), LINE(shc)) }
    else {
      if (shoe.t === 1) P.cap(g.hx, g.hy - 5, g.hx, g.hy, 3.4, sid, shc)
      if (shoe.t === 2) P.cap(g.hx, g.hy - 2, g.hx, g.hy, 3.4, sid, shc)
      P.ell(fx, fy, shoe.t === 3 ? 3.6 : 4.2, 2.4, sid, shc)
      const sole = shoe.t === 0 || shoe.t === 2 ? [244, 244, 240] : shoe.t === 3 ? [46, 36, 44] : SHADOW(SHADOW(shc))
      P.hline(Math.round(fx - 4), Math.round(fx + 4), Math.round(fy + 2), sole, sid)
      if (shoe.t === 0 || shoe.t === 2) { P.dot(fx - 1, fy - 1, [250, 250, 250], sid); P.dot(fx, fy - 1, [250, 250, 250], sid) }
      if (shoe.t === 2) P.hline(Math.round(g.hx - 3), Math.round(g.hx + 3), Math.round(g.hy - 2), [244, 244, 240], sid)
      if (shoe.t === 3) P.dot(fx - 1, fy - 1, LIGHT(LIGHT(shc)), sid)
    }
  }
  // cadera / falda
  const hip = P.part(); P.rect(32, 46, 17, 7, hip, bc)
  if (bot.t === 3) { P.poly([[31, 46], [49, 46], [53, 63], [27, 63]], hip, bc); for (const x of [32, 36, 40, 44, 48]) P.vline(x, 53, 62, SHADOW(bc), hip) }
  P.hline(32, 48, 47, LINE(bc), hip)
  if (bot.t === 1) { P.dot(36, 49, LIGHT(bc), hip); P.dot(44, 49, LIGHT(bc), hip) }
  // brazos
  const LA = seg(31, 29, la, 12, lb, 11, -1), RA = seg(49, 29, ra, 12, rb, 11, 1)
  const inFront = (a1, a2, hide) => !hide && a1 + a2 < -40 && a1 >= 12
  const arm = (A, hide) => {
    const up = P.part(), fo = P.part(), sl = top.sl
    P.cap(A.x, A.y, A.ex, A.ey, 2.7, up, sl === "long" ? sc : skin)
    if (sl === "short") P.cap(A.x, A.y, A.x + (A.ex - A.x) * 0.6, A.y + (A.ey - A.y) * 0.6, 3.1, up, sc)
    P.cap(A.ex, A.ey, A.hx, A.hy, 2.3, fo, sl === "long" ? sc : skin)
    if (sl === "long") P.cap(A.ex + (A.hx - A.ex) * 0.8, A.ey + (A.hy - A.ey) * 0.8, A.hx, A.hy, 2.4, fo, SHADOW(sc))
    if (!hide) P.ell(A.hx, A.hy + 0.6, 2.2, 2.2, P.part(), skin)
  }
  P.rect(37, 22, 7, 6, P.part(), SHADOW(skin))
  if (!inFront(la, lb, hideL)) arm(LA, hideL); if (!inFront(ra, rb, hideR)) arm(RA, hideR)
  const torso = P.part()
  P.poly([[30, 26], [50, 26], [52, 31], [50, 48], [30, 48], [28, 31]], torso, tc)
  if (top.t !== 6 && top.t !== 3) for (const [x, y] of [[38, 26], [39, 27], [40, 27], [41, 27], [42, 26]]) P.dot(x, y, LINE(tc), torso)
  topDeco(P, top, skin, torso)
  if (hideL) { P.hline(31, 33, 46, LINE(tc), torso) } if (hideR) { P.hline(47, 49, 46, LINE(tc), torso) }
  if (inFront(la, lb, hideL)) arm(LA, hideL); if (inFront(ra, rb, hideR)) arm(RA, hideR)
  // accesorios de cuello y pecho
  const at = acc.t, dk = LINE(ac)
  if (at === 17) { P.vline(32, 27, 44, dk, torso); P.vline(48, 27, 44, dk, torso); P.vline(33, 27, 44, ac, torso); P.vline(47, 27, 44, ac, torso) }
  if (at === 13) { const k = P.part(); P.rect(33, 24, 15, 4, k, ac); P.rect(43, 27, 4, 9, k, ac) }
  if (at === 14) { for (let x = 34; x <= 46; x++) P.dot(x, 27 + (Math.abs(x - 40) < 3 ? 2 : Math.abs(x - 40) < 5 ? 1 : 0), ac, torso); P.dot(40, 30, LIGHT(ac), torso) }
  if (at === 15) for (let y = 28; y <= 40; y++) { P.dot(40, y, ac, torso); if (y > 29) P.dot(39, y, ac, torso); if (y > 31 && y < 39) P.dot(41, y, SHADOW(ac), torso) }
  if (at === 16) for (const [x, y] of [[37, 27], [38, 28], [37, 29], [43, 27], [42, 28], [43, 29], [39, 28], [40, 28], [41, 28]]) P.dot(x, y, ac, torso)
  if (at === 23) { P.vline(38, 27, 32, hex("#3a6ad8"), torso); P.vline(42, 27, 32, hex("#3a6ad8"), torso); for (const [x, y] of [[39, 33], [40, 33], [41, 33], [39, 34], [40, 34], [41, 34], [40, 35]]) P.dot(x, y, ac, torso) }
  // cabeza
  const head = P.part()
  P.ell(CX, HY, 8, 9, head, skin); P.ell(CX - 8.5, HY + 1, 1.3, 2, head, skin); P.ell(CX + 8.5, HY + 1, 1.3, 2, head, skin)
  face(P, v, head)
  hairFront(P, hair.t, hc, hair.hl)
  if (at >= 0 && ![13, 14, 15, 16, 17, 22, 23].includes(at)) {
    const k = P.part(), lt2 = LIGHT(ac)
    if (at === 0) { P.ell(CX, HY - 4, 9.5, 7, k, ac, (x, y) => y <= HY - 4); P.ell(CX - 1, HY - 4, 10, 2, P.part(), SHADOW(ac), (x, y) => y >= HY - 5) }
    if (at === 1) { P.ell(CX, HY - 4, 9.5, 7, k, ac, (x, y) => y <= HY - 4); P.rect(CX + 6, HY - 8, 5, 2, k, SHADOW(ac)) }
    if (at === 2) { P.ell(CX, HY - 4, 9.5, 8, k, ac, (x, y) => y <= HY - 3); P.hline(CX - 9, CX + 9, HY - 4, dk, k); P.ell(CX, HY - 13, 2.5, 2.5, P.part(), lt2) }
    if (at === 3) { P.ell(CX, HY - 5, 15, 2.5, k, ac); P.ell(CX, HY - 9, 7.5, 5, k, ac, (x, y) => y <= HY - 5); P.hline(CX - 7, CX + 7, HY - 6, dk, k) }
    if (at === 4) { P.ell(CX, HY - 5, 12, 2, k, ac); P.rect(CX - 7, HY - 18, 15, 13, k, ac); P.rect(CX - 7, HY - 8, 15, 2, k, hex("#c2343b")) }
    if (at === 5) { P.poly([[CX - 7, HY - 7], [CX - 8, HY - 14], [CX - 4, HY - 10], [CX, HY - 15], [CX + 4, HY - 10], [CX + 8, HY - 14], [CX + 7, HY - 7]], k, ac); P.dot(CX, HY - 9, hex("#c2343b"), k) }
    if (at === 6) P.ell(CX, HY - 1, 10, 10.5, k, ac, (x, y) => y <= HY - 4 && ((x - CX) ** 2 / 110 + (y - HY + 1) ** 2 / 121) > 0.72)
    if (at === 7) { P.poly([[CX + 5, HY - 9], [CX + 1, HY - 12], [CX + 1, HY - 6]], k, ac); P.poly([[CX + 5, HY - 9], [CX + 9, HY - 12], [CX + 9, HY - 6]], k, ac); P.dot(CX + 5, HY - 9, dk, k) }
    if (at === 8 || at === 9 || at === 10) {
      const f = (x, y) => P.set(x, y, k, at === 10 ? ac : dk)
      for (const ex of [CX - 5, CX + 2]) { if (at === 10) P.rect(ex, HY, 4, 3, k, ac); else { for (let x = ex; x < ex + 4; x++) { f(x, HY - 1); f(x, HY + 3) } for (let y = HY; y <= HY + 2; y++) { f(ex - 1, y); f(ex + 4, y) } } }
      f(CX - 1, HY); f(CX, HY); if (at === 10) { P.dot(CX - 4, HY, lt2, k); P.dot(CX + 3, HY, lt2, k) }
      if (at === 8) for (const ex of [CX - 5, CX + 2]) { f(ex - 1, HY - 1); f(ex + 4, HY - 1) }
    }
    if (at === 11) { P.ell(CX + 3.5, HY + 1.5, 2.5, 2, k, ac); for (let x = CX - 8; x <= CX + 8; x++) P.dot(x, HY - 3 + Math.round((x - CX) * 0.25), dk) }
    if (at === 12) { P.ell(CX, HY - 1, 10, 10.5, k, ac, (x, y) => y <= HY - 5 && ((x - CX) ** 2 / 110 + (y - HY + 1) ** 2 / 121) > 0.8); P.rect(CX - 11, HY - 2, 3, 6, k, ac); P.rect(CX + 9, HY - 2, 3, 6, k, ac) }
    if (at === 18) P.rect(CX - 8, HY - 6, 17, 2, k, ac)
    if (at === 19) P.ell(CX, HY + 6, 6, 3.5, k, ac)
    if (at === 20) { P.set(CX - 9, HY + 3, k, ac); P.set(CX + 9, HY + 3, k, ac) }
    if (at === 21) { P.rect(CX - 7, HY - 1, 15, 4, k, ac); for (const x of [CX - 4, CX - 3, CX + 3, CX + 4]) P.dot(x, HY + 1, [20, 20, 26], k) }
    if (at === 24) { P.ell(CX, HY - 2, 9.5, 9.5, k, ac, (x, y) => y >= HY - 7 && y <= HY - 5); P.poly([[CX + 8, HY - 6], [CX + 13, HY - 3], [CX + 11, HY - 8]], k, ac) }
  }
  return P.finish()
}

// ---------------- salida ----------------
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
const CACHE = new Map()
const keyOf = (v, bust) => (bust ? "b" : "f") + PARTS.map(([k]) => v[k]).join(".")
export function avatarURL(a, opts = {}) {
  if (typeof document === "undefined") return BLANK
  const v = normAvatar(a, opts.seed), bust = !!opts.bust, key = keyOf(v, bust)
  if (CACHE.has(key)) return CACHE.get(key)
  const px = render(v), full = document.createElement("canvas"); full.width = W; full.height = H
  full.getContext("2d").putImageData(new ImageData(px, W, H), 0, 0)
  let cv = full
  if (bust) { cv = document.createElement("canvas"); cv.width = 32; cv.height = 32; cv.getContext("2d").drawImage(full, CX - 16, POSES[v.pose].l[4] + 4, 32, 32, 0, 0, 32, 32) }
  const url = cv.toDataURL("image/png"); CACHE.set(key, url); return url
}
export function avatarImg(a, opts = {}) {
  return `<img class="av-px ${opts.bust ? "bust" : ""}" src="${avatarURL(a, opts)}" alt="${esc(opts.title || "Avatar")}" draggable="false">`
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
