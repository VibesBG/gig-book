// Draws the little stage on welcome.html and writes it between the <!--fig--> marks there.
// Needs the Anatomy kit (MIT): node src/welcome-figure.mjs <folder of the anatomy skill>
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
const KIT = process.argv[2]; if (!KIT) { console.error("usage: node src/welcome-figure.mjs <anatomy folder>"); process.exit(1); }
const k = await import(pathToFileURL(join(KIT, "kit/iso-kit.mjs")).href);
const G = await import(pathToFileURL(join(KIT, "kit/lathe.mjs")).href);
const PAGE = join(dirname(fileURLToPath(import.meta.url)), "../welcome.html");

const W = 640, H = 432;
const DECK = { x: -156, y: -84, w: 330, d: 168, r: 6 }, DH = 12, FH = 7;
const P = k.fitProjection([...k.boxCorners(DECK, -DH - FH, 0), [-118, -40, 124], [0, -44, 124], [150, -36, 114]], W, H, { pad: 10, azimuth: 64, elevation: 27 });

const at = (p) => k.iso(p, P);
const S = (paths, style = {}) => k.solidSvg(paths, { tone: "mid", ...style });
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts.map(at), style);
const box = (x, y, w, d, z, h, o = {}) => S(k.slabOf({ x, y, w, d, r: o.r ?? 1 }, z, h, P, o.steps ?? 3, o.bevel ?? 0), o);
const cyl = (x, y, r, z, h, o = {}) => S(k.cylinder(x, y, r, z, h, P, o.steps ?? 28, o.bevel ?? 0), o);
// a round bar between two points
const bar = (a, b, r, o = {}) => { const v = b.map((n, i) => n - a[i]), l = Math.hypot(...v); return S(G.disc(0, l, r, G.frameAlong(a, v.map((n) => n / l)), P), o); };
// a panel leaning back by `lean` degrees: x runs right, y up the panel, s out of it toward the player
const panel = (x, y, z, lean) => { const t = lean * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return { o: [x, y, z], a: [0, c, s], u: [1, 0, 0], v: [0, -s, c] }; };
const on = (F, px, py, s = 0) => [0, 1, 2].map((i) => F.o[i] + F.u[i] * px + F.v[i] * py + F.a[i] * s);
const rr = (x, y, w, h, r, n = 5) => k.roundedPlan({ x, y, w, d: h, r }, n);
const slab = (F, x, y, w, h, r, s0, s1, o) => S(G.prismOf(F, rr(x, y, w, h, r), s0, s1, P), o);
const flat = (F, x, y, w, h, r, s) => k.pathOf ? k.pathOf(rr(x, y, w, h, r).map((p) => at(on(F, p[0], p[1], s))), true) : "M" + rr(x, y, w, h, r).map((p) => at(on(F, p[0], p[1], s)).map((n) => n.toFixed(1)).join(" ")).join("L") + "Z";
const fillOf = (cls, d) => `<path class="${cls}" d="${d}"/>`;
const text = (F, x, y, s, size, cls, body, extra = "") => {
  const o = at(on(F, x, y, s)), a = at(on(F, x + 1, y, s)), b = at(on(F, x, y - 1, s));
  return `<text class="${cls}" ${extra} transform="matrix(${[a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1], o[0], o[1]].map((n) => n.toFixed(3)).join(" ")})" font-size="${size}">${body}</text>`;
};

// What a screen shows: the song's name bar, two rows of chords and the words under each as bars
const SONG = ["G", "D", "Em", "C"];
function screen(F, id, x, y, w, h, s, size) {
  const m = w * 0.07, top = y + h, col = (w - 2 * m) / 2, row = (h * 0.84) / 2;
  let out = fillOf("bf-scr", flat(F, x, y, w, h, 1.6, s));
  out += fillOf("bf-bar", flat(F, x + m, top - h * 0.105, w * 0.4, h * 0.045, 0.4, s));
  SONG.forEach((c, i) => {
    const cx = x + m + (i % 2) * col, base = top - h * 0.16 - (i > 1 ? row : 0) - size * 0.74;
    out += fillOf("bf-hit", flat(F, cx - 1.4, base - size * 0.17, col + 0.6, size * 1.04, 1.4, s)).replace("<path", `<path data-hit="${i}"`);
    out += text(F, cx, base, s, size, "bf-chord", c, `data-c="${i}"`);
    out += fillOf("bf-word", flat(F, cx, base - size * 0.48, col * (i % 2 ? 0.62 : 0.84), h * 0.035, 0.3, s));
  });
  return `<g data-scr="${id}">${out}</g>`;
}

const items = []; const put = (x, y, svg, bias = 0) => items.push({ z: k.depthOf([x, y, 0], P) + bias, svg });

/* the deck */
let deck = `<path class="iso-halo" d="${k.haloOf(DECK, -DH - FH, DH, P)}"/>`;
const feet = [...k.corners(DECK, 20), [-50, 64], [50, 64], [136, 0]].sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
for (const [x, y] of feet) deck += cyl(x, y, 6, -DH - FH, 2, { tone: "lo" }) + cyl(x, y, 4, -DH - FH + 2, FH - 2);
deck += S(k.slabOf(DECK, -DH, DH, P, 6, 1.4), { inner: L(k.sideSeam(DECK, -3.4, P, 6) + k.sideSeam(DECK, -9.4, P, 6), { tone: "faint" }) });
for (let y = -63; y < 84; y += 21) deck += L(k.lineOnTop([DECK.x, y], [DECK.x + DECK.w, y], 0, P), { tone: "faint" });
[-104, -30, 46, 110].forEach((x, i) => { for (let r = 0; r < 8; r++) if ((r + i) % 2 === 0) { const y0 = DECK.y + r * 21; deck += L(k.lineOnTop([x, y0], [x, y0 + 21], 0, P), { tone: "faint" }) + D([[x - 2.4, y0 + 5, 0], [x - 2.4, y0 + 16, 0], [x + 2.4, y0 + 5, 0], [x + 2.4, y0 + 16, 0]], { size: 0.45, tone: "lo" }); } });
for (const [x, y] of k.corners(DECK, 7)) deck += L(k.ring(x, y, 2.2, 0, P, 16), { tone: "lo" }) + D([[x, y, 0]], { size: 0.6 });

/* cables lying on the deck, all from the stage box; the signal runs over the same line */
const route = (pts, r = 9) => { let d = ""; pts.forEach((p, i) => { const q = (a) => at([a[0], a[1], 0.4]).map((n) => n.toFixed(1)).join(" ");
  if (!i) { d += "M" + q(p); return; } if (i === pts.length - 1) { d += "L" + q(p); return; }
  const to = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.min(r, l / 2) / l; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  d += "L" + q(to(p, pts[i - 1])) + "Q" + q(p) + " " + q(to(p, pts[i + 1])); }); return d; };
const BOX = { x: -72, y: 38, w: 40, d: 22, r: 2 };
const VOICE = [-88, -22], KEYS = [0, -36], GUIT = [84, -12], YOU = [28, 56];
const CABLES = {
  you: [[YOU[0], YOU[1] + 0], [YOU[0] - 24, YOU[1]], [BOX.x + BOX.w, 53]],
  voice: [[BOX.x + 7, BOX.y], [BOX.x + 7, 16], [VOICE[0], 16], VOICE],
  keys: [[BOX.x + 20, BOX.y], [BOX.x + 20, 10], [KEYS[0] - 14, 10], [KEYS[0] - 14, KEYS[1]]],
  guitar: [[BOX.x + BOX.w, 45], [-6, 45], [-6, 24], [GUIT[0], 24], GUIT],
};
let cables = "";
for (const [id, pts] of Object.entries(CABLES)) { const d = route(pts); cables += `<path class="bf-cable-edge" d="${d}"/><path class="bf-cable" d="${d}"/><path class="bf-run" data-run="${id}" d="${d}"/>`; }
for (const [x, y] of [[VOICE[0], 2], [GUIT[0], 10], [-20, 24], [48, 24]]) cables += box(x - 3, y - 1.4, 6, 2.8, 0, 1.6, { tone: "lo", r: 0.6 });   // cable tape clips

/* the stage box */
{ let b = S(k.slabOf(BOX, 0, 15, P, 4, 0.8), { tone: "mid", inner: L(k.sideSeam(BOX, 3, P, 4) + k.sideSeam(BOX, 12, P, 4), { tone: "faint" }) });
  for (let i = 0; i < 4; i++) { const x = BOX.x + 6 + i * 9.3; b += L(k.sideRing([x, BOX.y + BOX.d, 7.5], 3, "y", P), { tone: "mid" }) + D([[x - 1.1, BOX.y + BOX.d, 8.2], [x + 1.1, BOX.y + BOX.d, 8.2], [x, BOX.y + BOX.d, 6.3]], { size: 0.5 }); }
  b += L(k.planOutline(k.insetPlan(BOX, 3), 15, P), { tone: "faint" });
  b += bar([BOX.x + 10, BOX.y + 11, 15], [BOX.x + 10, BOX.y + 11, 20], 1.2) + bar([BOX.x + 30, BOX.y + 11, 15], [BOX.x + 30, BOX.y + 11, 20], 1.2) + bar([BOX.x + 8.8, BOX.y + 11, 20.6], [BOX.x + 31.2, BOX.y + 11, 20.6], 1.4, { tone: "hi" });
  const p = at([BOX.x + 36, BOX.y + 18, 15]); b += `<circle class="bf-led" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1.9"/>`;
  put(BOX.x + 20, BOX.y + 11, b); }

/* a music stand with a tablet on it */
function tripod(x, y, reach, hub) { let o = ""; const legs = [[0, -1], [-0.87, 0.5], [0.87, 0.5]].map(([a, b]) => [x + a * reach, y + b * reach]).sort((a, b) => k.depthOf([...a, 0], P) - k.depthOf([...b, 0], P));
  for (const [a, b] of legs) o += bar([a, b, 1.6], [x, y, hub], 1.1) + S(G.sphereOf([a, b, 1.6], 1.9, P), { tone: "lo" }); return o; }
function musicStand([x, y], id, zc, w, h, size) {
  let o = cyl(x, y, 6, 0, 3, { tone: "mid", bevel: 0.4 }) + cyl(x, y, 2, 3, 12, { crease: "none" }) + tripod(x, y, 19, 17) + cyl(x, y, 3, 14, 6) + cyl(x, y, 2, 20, zc - 46, { crease: "none" });
  const zk = zc - 26; o += cyl(x, y, 3, zk, 6) + bar([x + 3, y, zk + 3], [x + 7, y, zk + 3], 0.9) + S(G.disc(0, 2, 2.6, G.frameAlong([x + 7, y, zk + 3], [1, 0, 0]), P)) + cyl(x, y, 1.4, zk + 6, 18, { crease: "none" });
  const F = panel(x, y + 1, zc, 20);
  o += slab(F, -w / 2 - 4, -h / 2 - 3, w + 8, h + 1, 3, -1.6, 0, { tone: "mid" });
  o += slab(F, -w / 2 - 4, -h / 2 - 4.4, w + 8, 1.6, 0.6, -1.6, 6, { tone: "mid" });
  o += slab(F, -w / 2, -h / 2 - 2.6, w, h, 3, 0, 2.2, { tone: "hi", crease: "lo" });
  o += screen(F, id, -w / 2 + 2.4, -h / 2 - 0.2, w - 4.8, h - 4.8, 2.2, size);
  return o; }
put(...VOICE, musicStand(VOICE, "voice", 76, 58, 50, 11.8));
put(...GUIT, `<g class="bf-tap" data-tap="capo">${musicStand(GUIT, "guitar", 78, 58, 50, 11.8)}</g>`);

/* the singer's microphone on a boom */
{ const x = -140, y = -44; let o = cyl(x, y, 13, 0, 2.4, { steps: 48, bevel: 0.6 }) + L(k.ring(x, y, 9, 2.4, P, 40), { tone: "faint" }) + cyl(x, y, 3, 2.4, 3) + cyl(x, y, 1.7, 5.4, 60, { crease: "none" }) + cyl(x, y, 2.6, 65, 7) + cyl(x, y, 1.2, 72, 34, { crease: "none" }) + S(G.sphereOf([x, y, 107], 3.2, P));
  const a = [x - 12, y - 4, 101], b = [x + 24, y + 8, 119]; o += bar(a, b, 1.1) + S(G.disc(-5, 2, 2.4, G.frameAlong(a, [0.86, 0.287, 0.43].map((n) => n / Math.hypot(0.86, 0.287, 0.43))), P), { tone: "lo" });
  const F = G.frameAlong(b, G.radialOf ? (() => { const v = [0.8, 0.5, -0.34], l = Math.hypot(...v); return v.map((n) => n / l); })() : [1, 0, 0]);
  o += S(G.solidOf([[-3, 1.6], [0, 2], [13, 3], [14, 3.6], [15.4, 3.6]], F, P)) + S(G.sphereOf(G.pointOf(F, 18.4, 0, 0), 5, P), { tone: "hi" }) + L(G.ribsOf(F, 15.4, 15.4 + 0.1, 3.6, 4, P), { tone: "lo" });
  const c = G.pointOf(F, 18.4, 0, 0), B = G.frameAlong(c, F.a); for (const s of [-2.6, 0, 2.6]) o += L(G.arcOf(B, s, Math.sqrt(25 - s * s), P, { slope: -s / Math.sqrt(25 - s * s) }), { tone: "lo" });
  put(x, y, o); }

/* keyboard on a crossed stand, its tablet on a holder behind the keys */
{ const [x, y] = KEYS, w = 92, z = 46; let o = ""; cables += box(x - 18, y - 6, 8, 8, 0, 5, { r: 1.4 });
  const back = y - 12, front = y + 10;
  const cross = (yy) => bar([x - 32, yy, 1.6], [x + 32, yy, z - 2], 1.5) + bar([x + 32, yy + 2.6, 1.6], [x - 32, yy + 2.6, z - 2], 1.5) + S(G.disc(0, 1.4, 2.6, G.frameAlong([x, yy + 4, (z - 0.4) / 2], [0, 1, 0]), P));
  o += cross(back) + bar([x - 32, back, 1.6], [x - 32, front, 1.6], 1.8, { tone: "lo" }) + cross(front) + bar([x + 32, back, 1.6], [x + 32, front + 4, 1.6], 1.8, { tone: "lo" });
  const zc = 96, F = panel(x, back - 1, zc, 18);
  o += bar([x - 14, back - 2, z], [x - 14, back - 2, zc - 14], 1.3) + bar([x + 14, back - 2, z], [x + 14, back - 2, zc - 14], 1.3);
  o += slab(F, -33, -28, 66, 48, 3, -1.6, 0) ;
  const body = { x: x - w / 2, y: y - 16, w, d: 34, r: 2.5 };
  o += S(k.slabOf(body, z, 9, P, 4, 0.8), { inner: L(k.sideSeam(body, z + 2.4, P, 4), { tone: "faint" }) });
  const top = z + 9, ky = y - 1, kd = 17, n = 22, kw = (w - 12) / n, x0 = x - w / 2 + 6;
  o += fillOf("bf-keys", "M" + [[x0, ky], [x0 + n * kw, ky], [x0 + n * kw, ky + kd], [x0, ky + kd]].map(([a, b]) => at([a, b, top]).map((v) => v.toFixed(1)).join(" ")).join("L") + "Z");
  let g = ""; for (let i = 0; i <= n; i++) g += k.lineOnTop([x0 + i * kw, ky], [x0 + i * kw, ky + kd], top, P); o += L(g + k.lineOnTop([x0, ky], [x0 + n * kw, ky], top, P) + k.lineOnTop([x0, ky + kd], [x0 + n * kw, ky + kd], top, P), { tone: "lo" });
  for (let i = 0; i < n - 1; i++) if (![2, 6].includes(i % 7)) o += box(x0 + (i + 0.68) * kw, ky, kw * 0.62, kd * 0.58, top, 1.1, { tone: "lo", r: 0.3, steps: 2 });
  for (let i = 0; i < 6; i++) { const cx = x - w / 2 + 12 + i * 7; o += cyl(cx, y - 9, 1.9, top, 1.8, { steps: 16 }) + L(k.lineOnTop([cx, y - 9], [cx, y - 7.1], top + 1.8, P), { tone: "hi" }); }
  const lcd = { x: x + 8, y: y - 12.5, w: 28, d: 7, r: 1 }; o += S(k.slabOf(lcd, top, 0.6, P, 3), { tone: "lo", crease: "none" }) + L(k.planOutline(k.insetPlan(lcd, 1.2), top + 0.6, P), { tone: "faint" });
  o += slab(F, -33, -29.4, 66, 1.6, 0.6, -1.6, 6) + slab(F, -29, -27.6, 58, 50, 3, 0, 2.2, { tone: "hi", crease: "lo" }) + screen(F, "keys", -26.6, -25.2, 53.2, 45.2, 2.2, 11.8);
  put(x, y, o); }

/* the guitar amp, and the guitar on its stand */
{ const A = { x: 92, y: -78, w: 44, d: 24, r: 2.5 }; let o = S(k.slabOf(A, 2.6, 50, P, 4, 1), { tone: "mid", inner: L(k.sideSeam(A, 40, P, 4), { tone: "lo" }) });
  const F = panel(A.x + A.w / 2, A.y + A.d, 0, 0);
  o += L(flat(F, -19, 6, 38, 31, 2, 0), { tone: "mid" });
  let mesh = ""; for (let i = 1; i < 13; i++) mesh += k.segment(on(F, -19 + i * (38 / 13), 6, 0), on(F, -19 + i * (38 / 13), 37, 0), P); for (let i = 1; i < 11; i++) mesh += k.segment(on(F, -19, 6 + i * (31 / 11), 0), on(F, 19, 6 + i * (31 / 11), 0), P); o += L(mesh, { tone: "faint" });
  o += L(k.sideRing([A.x + A.w / 2, A.y + A.d, 21.5], 13, "y", P) + k.sideRing([A.x + A.w / 2, A.y + A.d, 21.5], 4.4, "y", P), { tone: "lo" });
  for (let i = 0; i < 6; i++) o += S(G.disc(0, 2, 1.8, G.frameAlong([A.x + 7 + i * 5.6, A.y + A.d, 46], [0, 1, 0]), P));
  o += bar([A.x + 12, A.y + 12, 52.6], [A.x + 12, A.y + 12, 57], 1.1) + bar([A.x + 32, A.y + 12, 52.6], [A.x + 32, A.y + 12, 57], 1.1) + bar([A.x + 10.6, A.y + 12, 57.6], [A.x + 33.4, A.y + 12, 57.6], 1.5, { tone: "hi" });
  let f = ""; for (const [x, y] of [[A.x + 6, A.y + 5], [A.x + 38, A.y + 5], [A.x + 6, A.y + 19], [A.x + 38, A.y + 19]]) f += cyl(x, y, 2.6, 0, 2.6, { tone: "lo", steps: 16 });
  put(A.x + 22, A.y + 12, f + o); }
{ const x = 148, y = -34; let o = tripod(x, y, 13, 12); const F = panel(x, y + 5, 24, 9);
  const circ = (cy, r) => Array.from({ length: 40 }, (_, i) => [r * Math.cos(i / 40 * 2 * Math.PI), cy + r * Math.sin(i / 40 * 2 * Math.PI)]);
  o += S(G.prismOf(F, circ(18, 11.5), 0, 5, P), { tone: "mid" }) + S(G.prismOf(F, circ(0, 15.5), 0, 5, P), { tone: "mid" });
  o += L("M" + circ(10, 4.6).map((p) => at(on(F, p[0], p[1], 5)).map((n) => n.toFixed(1)).join(" ")).join("L") + "Z", { tone: "mid" });
  o += slab(F, -2.2, 12, 4.4, 62, 0.5, 5, 6.6, { tone: "hi" }) + slab(F, -3.6, 73, 7.2, 14, 1.4, 3.6, 5.6, { tone: "hi" });
  let fr = ""; for (let i = 0, p = 72; i < 12; i++) { fr += k.segment(on(F, -2.2, p, 6.6), on(F, 2.2, p, 6.6), P); p -= 5.8 * Math.pow(0.93, i); } o += L(fr, { tone: "lo" });
  o += slab(F, -6, -6.4, 12, 2.6, 0.8, 5, 6.4, { tone: "hi" });
  for (const s of [-1.3, 0, 1.3]) o += L(k.segment(on(F, s, -5, 6.8), on(F, s, 80, 6.8), P), { tone: "mid", free: true });
  for (const s of [-1, 1]) for (const h of [76, 80, 84]) o += D([on(F, s * 5, h, 5)], { size: 1, tone: "hi" });
  put(x, y, o); }

/* the floor monitor */
{ const x = 98, y = 60, w = 44, F = { o: [x - w / 2, y, 0], a: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] };
  let o = S(G.prismOf(F, [[-15, 0], [13, 0], [13, 5], [-7, 23], [-15, 23]], 0, w, P));
  const n = [0, 18, 20], l = Math.hypot(18, 20), M = { o: [x, y + 13, 5], a: n.map((v) => v / l), u: [1, 0, 0], v: [0, -20 / l, 18 / l] };
  o += L(flat(M, -19, 2.4, 38, 22, 2, 0), { tone: "mid" }); let g = ""; for (let i = 1; i < 14; i++) g += k.segment(on(M, -19 + i * 38 / 14, 2.4), on(M, -19 + i * 38 / 14, 24.4), P); for (let i = 1; i < 8; i++) g += k.segment(on(M, -19, 2.4 + i * 22 / 8), on(M, 19, 2.4 + i * 22 / 8), P); o += L(g, { tone: "faint" });
  put(x, y, o); }

/* your phone, on a short stand at the front */
{ const [x, y] = YOU; let o = cyl(x, y, 15, 0, 2.6, { steps: 52, bevel: 0.6 }) + L(k.ring(x, y, 11, 2.6, P, 44), { tone: "faint" }) + cyl(x, y, 3.4, 2.6, 4) + cyl(x, y, 1.9, 6.6, 14, { crease: "none" }) + S(G.sphereOf([x, y, 22], 3.4, P));
  const pw = 46, ph = 58, F = panel(x, y + 2, 25 + ph / 2, 16);
  o += slab(F, -9, -ph / 2 - 3, 18, ph * 0.6, 2, -3, 0) + slab(F, -7, -ph / 2 - 3.4, 14, 3.4, 1, -3, 5);
  o += slab(F, -pw / 2, -ph / 2, pw, ph, 6, 0, 3, { tone: "hi", lit: true });
  o += screen(F, "you", -pw / 2 + 2.4, -ph / 2 + 2.6, pw - 4.8, ph - 5.2, 3, 11);
  put(x, y, `<g class="bf-tap" data-tap="edit">${o}</g>`); }

items.sort((a, b) => a.z - b.z);
const svg = k.figureSvg({ width: W, height: H, label: "", className: "bf", body: [deck, cables, ...items.map((i) => i.svg)] });
const page = readFileSync(PAGE, "utf8"), m = /<!--fig-->[\s\S]*?<!--\/fig-->/;
if (!m.test(page)) { console.error("no <!--fig--> marks in welcome.html"); process.exit(1); }
const nl = page.includes("\r\n") ? "\r\n" : "\n";
writeFileSync(PAGE, page.replace(m, () => `<!--fig-->${nl}<template id="bandFig">${svg}</template>${nl}<!--/fig-->`));
console.log("figure", Math.round(svg.length / 1024) + " KB", (svg.match(/iso-solid/g) || []).length + " solids", (svg.match(/<path/g) || []).length + " paths");
