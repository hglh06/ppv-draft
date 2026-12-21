// Avatares de los trainers en pixel art estilo sprite de entrenador de GBA (diseño original).
// Se dibujan pixel por pixel en un lienzo de 80x100: cuerpo alto (la cabeza mide ~1/5), sombreado de
// tres tonos (luz desde la izquierda) y contorno oscuro.

export const esc = s => String(s ?? "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]))
export const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] }
export const mix = (c, t, f) => c.map((v, i) => Math.round(v + (t[i] - v) * f))
export const LIGHT = c => mix(c, [255, 250, 235], 0.32)
export const SHADOW = c => mix(mix(c, [40, 20, 70], 0.32), [0, 0, 0], 0.08)
export const LINE = c => mix(c, [22, 12, 30], 0.74)
export const W = 80, H = 100, CX = 40, HY = 15

export class Px {
  constructor() { this.c = new Uint8ClampedArray(W * H * 3); this.id = new Int16Array(W * H).fill(-1); this.dec = new Uint8Array(W * H); this.n = 0; this.flat = new Set(); this.oy = 0 }
  part(flat) { const id = this.n++; if (flat) this.flat.add(id); return id }
  set(x, y, id, col) { x = Math.round(x); y = Math.round(y + this.oy); if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; this.id[i] = id; this.dec[i] = 0; this.c.set(col, i * 3) }
  dot(x, y, col, onlyOn) { x = Math.round(x); y = Math.round(y + this.oy); if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; if (this.id[i] < 0) return; if (onlyOn != null && this.id[i] !== onlyOn) return; this.dec[i] = 1; this.c.set(col, i * 3) }
  rect(x0, y0, w, h, id, col) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.set(x, y, id, col) }
  ell(cx, cy, rx, ry, id, col, clip) { for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const dx = (x - cx) / (rx + 0.42), dy = (y - cy) / (ry + 0.42); if (dx * dx + dy * dy <= 1 && (!clip || clip(x, y))) this.set(x, y, id, col) } }
  cap(x1, y1, x2, y2, r, id, col) {
    const minx = Math.floor(Math.min(x1, x2) - r - 1), maxx = Math.ceil(Math.max(x1, x2) + r + 1), miny = Math.floor(Math.min(y1, y2) - r - 1), maxy = Math.ceil(Math.max(y1, y2) + r + 1)
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L)), px = x1 + t * dx - x, py = y1 + t * dy - y
      if (px * px + py * py <= r * r + 0.3) this.set(x, y, id, col) } }
  poly(pts, id, col) {
    const ys = pts.map(p => p[1]), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys))
    for (let y = y0; y <= y1; y++) { const xs = [], yy = y + 0.5
      for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]
        if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + (yy - ay) / (by - ay) * (bx - ax)) }
      xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, id, col) } }
  hline(x0, x1, y, col, on) { for (let x = x0; x <= x1; x++) this.dot(x, y, col, on) }
  vline(x, y0, y1, col, on) { for (let y = y0; y <= y1; y++) this.dot(x, y, col, on) }
  finish() {
    const id = this.id, base = new Uint8ClampedArray(this.c), out = new Uint8ClampedArray(W * H * 4)
    const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -1 : id[y * W + x]
    const bc = i => [base[i * 3], base[i * 3 + 1], base[i * 3 + 2]]
    // tono por volumen: en cada fila, cada tramo de una pieza se ve como cilindro con luz a la izquierda
    const tone = new Int8Array(W * H)
    for (let y = 0; y < H; y++) { let x = 0
      while (x < W) { const k = id[y * W + x]; let e = x; while (e + 1 < W && id[y * W + e + 1] === k) e++
        if (k >= 0) { const L = e - x + 1
          for (let q = x; q <= e; q++) { const f = (q - x + 0.5) / L
            tone[y * W + q] = L <= 2 ? 0 : (f > 0.64 || q >= e - 1 ? -1 : (f < 0.3 && L >= 5 && q > x ? 1 : 0)) } }
        x = e + 1 } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, k = id[i]; if (k < 0) continue
      let col = bc(i)
      if (!this.dec[i] && !this.flat.has(k)) {
        let t = tone[i]; if (at(x, y + 1) !== k) t = -1; else if (at(x, y - 1) !== k && t === 0) t = 1
        if (t < 0) col = SHADOW(col); else if (t > 0) col = LIGHT(col)
      }
      if ([at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].some(n => n > k)) col = LINE(bc(i))
      out.set([col[0], col[1], col[2], 255], i * 4)
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (id[i] >= 0) continue
      let j = -1; for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (at(a, b) >= 0) { j = b * W + a; break }
      if (j < 0) continue
      const lc = LINE(bc(j)); out.set([lc[0], lc[1], lc[2], 255], i * 4)
    }
    return out
  }
}
