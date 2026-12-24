/* The Still Wood. Sections: helpers, textures, geometry, world, statues, audio, input, game loop. */
{
const $ = id => document.getElementById(id), T = window.THREE;
if (!T) { $('start').textContent = 'The 3D library didn’t load. Reload to retry.'; throw new Error('three.js missing'); }
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;

// ---------- helpers ----------
let seed = (Math.random() * 1e9) | 0;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + (b - a) * rnd(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const V = (x, y, z) => new T.Vector3(x, y, z);
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g); };
const fbm = (x, y) => noise(x, y) * .5 + noise(x * 2.1, y * 2.1) * .27 + noise(x * 4.3, y * 4.3) * .15 + noise(x * 8.7, y * 8.7) * .08;
const height = (x, z) => (fbm(x * .045 + 40, z * .045 + 40) - .5) * 5.5 + (noise(x * .35, z * .35) - .5) * .25;

// ---------- textures ----------
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function tex(c, srgb = true, rx = 0, ry = rx) { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); } return t; }
function pixels(n, f) { return canvas(n, n, g => { const d = g.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = f(x / n, y / n), i = (y * n + x) * 4; d.data[i] = c[0]; d.data[i + 1] = c[1]; d.data[i + 2] = c[2]; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }); }
// blend the two edges so a noise function tiles
const tile = (f, x, y) => { const a = f(x, y), b = f(x + 1, y), c = f(x, y + 1), d = f(x + 1, y + 1); return mix(mix(b, a, x), mix(d, c, x), y); };
const barkC = pixels(256, (x, y) => { const v = tile((a, b) => { const r = Math.abs(fbm(a * 14 + fbm(a * 5, b * 3) * 2, b * 3) - .5) * 2; return Math.pow(r, .6) * .8 + fbm(a * 40, b * 14) * .35; }, x, y); const k = 40 + v * 135; return [k, k * .92, k * .84]; });
const stoneC = pixels(256, (x, y) => { const v = tile((a, b) => fbm(a * 7, b * 7) * .6 + noise(a * 60, b * 60) * .25 + noise(a * 120, b * 120) * .15, x, y); const pit = tile((a, b) => noise(a * 26 + 9, b * 26), x, y) > .8 ? .72 : 1; const k = (120 + v * 130) * pit; return [k, k * .985, k * .95]; });
const groundC = pixels(512, (x, y) => { const v = tile((a, b) => fbm(a * 9, b * 9), x, y), w = tile((a, b) => noise(a * 90, b * 90), x, y); const k = 34 + v * 60 + w * 30; return [k * 1.02, k * .9, k * .68]; });
{ const g = groundC.getContext('2d'); for (let i = 0; i < 2600; i++) { const s = R(3, 9), l = R(12, 40); g.save(); g.translate(R(0, 512), R(0, 512)); g.rotate(R(0, 7)); g.fillStyle = `hsl(${R(18, 48)} ${R(20, 42)}% ${l}% / .75)`; g.beginPath(); g.ellipse(0, 0, s, s * .38, 0, 0, 7); g.fill(); g.strokeStyle = '#0005'; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore(); } }
const needles = canvas(256, 128, (g, w, h) => { g.lineCap = 'round'; const twig = (x, y, a, l) => { const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; g.strokeStyle = '#2a2119'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); for (let i = 0; i < l * 1.5; i++) { const t = i / (l * 1.5), s = i % 2 ? 1 : -1; g.strokeStyle = `hsl(${R(95, 140)} ${R(14, 26)}% ${R(16, 34)}%)`; g.lineWidth = 1.7; const px = mix(x, ex, t), py = mix(y, ey, t), b = a + s * R(.5, 1), n = R(8, 15) * (1 - t * .4); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * n, py + Math.sin(b) * n); g.stroke(); } }; twig(2, h / 2, 0, w - 22); for (let i = 0; i < 13; i++) { const x = 18 + i * 16, s = i % 2 ? 1 : -1; twig(x, h / 2, s * R(.55, .85), (w - x) * .28 + 12); } });
const fern = canvas(128, 128, (g, w, h) => { g.lineCap = 'round'; for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * .27, l = R(80, 118); let x = 64, y = 127; for (let i = 0; i < 22; i++) { const b = a + (k - 4) * .02 * i, nx = x + Math.cos(b) * l / 22, ny = y + Math.sin(b) * l / 22; g.strokeStyle = `hsl(${R(50, 95)} ${R(18, 30)}% ${R(20, 36)}%)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); const q = (1 - i / 22) * 11 + 2; if (i > 3) for (const s of [-1, 1]) { g.moveTo(nx, ny); g.lineTo(nx + Math.cos(b + s * 1.05) * q, ny + Math.sin(b + s * 1.05) * q); } g.stroke(); x = nx; y = ny; } } });
const glowT = tex(canvas(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(.12, '#ffffffb0'); q.addColorStop(.4, '#ffffff30'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }));
const mistT = tex(canvas(256, 256, g => { for (let i = 0; i < 46; i++) { const a = R(0, 7), d = R(0, 66), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * .6, r = R(20, 56); const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, '#ffffff1c'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); } }));
const cookie = tex(canvas(256, 256, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); const q = g.createRadialGradient(128, 128, 0, 128, 128, 126); q.addColorStop(0, '#fff'); q.addColorStop(.28, '#eee'); q.addColorStop(.36, '#999'); q.addColorStop(.62, '#777'); q.addColorStop(.78, '#444'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); }));
$('grain').style.background = `url(${canvas(128, 128, g => { const d = g.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }).toDataURL()})`;

// ---------- geometry ----------
// grid surface from f(u,v) -> Vector3
function surface(nu, nv, f) { const p = [], uv = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); p.push(q.x, q.y, q.z); uv.push(i / nu * 2, j / nv * 2); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ix.push(a, b, d, a, d, c); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; }
// tapered tube through points
function tube(pts, rad, seg = 8, sides = 8, fold = 0) {
  const c = new T.CatmullRomCurve3(pts), fr = c.computeFrenetFrames(seg, false), len = c.getLength();
  const g = surface(sides, seg, (u, v) => { const i = Math.round(v * seg), a = u * Math.PI * 2, k = v * (rad.length - 1), q = Math.min(rad.length - 2, k | 0); const r = mix(rad[q], rad[q + 1], k - q) * (1 + fold * Math.sin(a * 6 + v * 5)); return c.getPoint(v).addScaledVector(fr.normals[i], Math.cos(a) * r).addScaledVector(fr.binormals[i], Math.sin(a) * r); });
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * .3); return g;
}
function merge(list) { let n = 0; list = list.map(g => g.index ? g.toNonIndexed() : g); list.forEach(g => n += g.attributes.position.count); const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3).fill(1); let o = 0; for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); if (g.attributes.color) C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setAttribute('color', new T.BufferAttribute(C, 3)); return g; }

function deadTree() {
  const H = R(8, 13), r = R(.24, .4), parts = [], pts = []; let x = 0, z = 0;
  for (let i = 0; i <= 6; i++) { pts.push(V(x, i / 6 * H - .4, z)); x += R(-.38, .38) * (i > 0 ? 1 : .2); z += R(-.38, .38) * (i > 0 ? 1 : .2); }
  parts.push(tube(pts, [r * 1.9, r * 1.05, r * .9, r * .7, r * .45, r * .08], 14, 9, .06));
  const c = new T.CatmullRomCurve3(pts);
  const branch = (p, d, l, w, depth) => { const q = [p.clone()], e = p.clone(), v = d.clone(); for (let i = 0; i < 4; i++) { v.add(V(R(-.35, .35), R(-.18, .32), R(-.35, .35))).normalize(); e.addScaledVector(v, l / 4); q.push(e.clone()); } parts.push(tube(q, [w, w * .6, w * .12], 5, depth ? 4 : 5)); if (depth < 1) for (let i = 1; i < 4; i++) branch(q[i], v.clone().add(V(R(-1, 1), R(-.2, .7), R(-1, 1))).normalize(), l * R(.35, .55), w * .45, depth + 1); };
  for (let i = 0; i < 8; i++) { const t = R(.28, .95), a = R(0, 6.28); branch(c.getPoint(t), V(Math.cos(a), R(.05, .6), Math.sin(a)).normalize(), (1.15 - t) * R(2.2, 4.4), r * .42 * (1.2 - t), 0); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + R(-.3, .3); parts.push(tube([V(0, .5, 0), V(Math.cos(a) * r * 1.7, .1, Math.sin(a) * r * 1.7), V(Math.cos(a) * r * 4, -.3, Math.sin(a) * r * 4)], [r * .5, r * .4, r * .1], 5, 5)); }
  return { wood: merge(parts), r };
}
function pine() {
  const H = R(11, 15), r = R(.24, .34), wood = [tube([V(0, -.4, 0), V(R(-.1, .1), H * .4, 0), V(0, H, 0)], [r * 1.6, r, r * .7, .02], 10, 8, .05)], leaf = [];
  for (let i = 0; i < 9; i++) { const a = R(0, 6.28), y = R(1.2, 4), l = R(.5, 1.3); wood.push(tube([V(0, y, 0), V(Math.cos(a) * l * .6, y - .05, Math.sin(a) * l * .6), V(Math.cos(a) * l, y - .3, Math.sin(a) * l)], [.045, .03, .006], 3, 4)); }
  for (let y = 3.4; y < H; y += .62) { const l = (1 - (y - 3) / (H - 2.6)) * 3 + .35, n = 6, o = R(0, 6); for (let i = 0; i < n; i++) { const a = o + i / n * 6.283 + R(-.2, .2), d = R(.18, .5), w = l * .3, cx = Math.cos(a), cz = Math.sin(a); leaf.push(surface(2, 1, (u, v) => V(cx * l * u - cz * w * (v * 2 - 1), y - d * l * u * u - Math.abs(v * 2 - 1) * .05, cz * l * u + cx * w * (v * 2 - 1)))); } }
  for (const g of leaf) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 2, u.getY(i) / 2); }
  return { wood: merge(wood), leaf: merge(leaf), r };
}

// ---------- statue sculpting ----------
const G = (x, y, a, b, c, d) => Math.exp(-(((x - a) / c) ** 2) - (((y - b) / d) ** 2));
const HEAD = V(0, 1.66, .05);
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
// The face is sculpted on a unit sphere (x across, y up, z out) and most of the vertices sit at the front.
// open: 0 closed mouth, 1 jaw dropped far past where it should stop.
function headGeo(open) {
  const col = [], g = surface(150, 118, (u, v) => {
    const q = u * 2 - 1, th = Math.PI * (q * .42 + q * q * q * .58), ph = Math.PI * (1 - v); // th 0 = straight ahead
    let y = Math.cos(ph), x = Math.sin(ph) * Math.sin(th), z = Math.sin(ph) * Math.cos(th); const a = Math.abs(x), front = smooth(.05, .4, z), side = x > 0 ? 1 : -1; let dz = 0, dark = 1;
    const jaw = smooth(-.05, -.9, y); let px = x * (1 - .14 * jaw), pz = z * (1 + front * .42 * smooth(-.15, -.85, y));
    if (front > 0) {
      const ex = (a - .335) / .195, al = Math.max(0, 1 - ex * ex), up = .035 + .118 * al + ex * .012, lo = .03 - .075 * al, inEye = Math.abs(ex) < 1 && y < up && y > lo;
      dz += .075 * Math.exp(-(((y - (.235 + (a - .1) * -.12)) / .055) ** 2)) * smooth(.66, .4, a) * smooth(.02, .14, a); // brow, pinched up in the middle
      dz -= .2 * G(a, y, .34, .03, .21, .14); dark -= .5 * G(a, y, .34, .03, .2, .13);
      const ball = 1 - ((a - .335) / .2) ** 2 - ((y - .03) / .155) ** 2; if (ball > 0) dz += .115 * Math.sqrt(ball);
      if (Math.abs(ex) < 1.12) { dz += .034 * Math.exp(-(((y - up - .012) / .017) ** 2)) + .024 * Math.exp(-(((y - lo + .012) / .015) ** 2)); dz -= .03 * Math.exp(-(((y - up - .055) / .014) ** 2)) * al; dark -= .6 * Math.exp(-(((y - up + .008) / .012) ** 2)) * (al > 0 ? 1 : 0) + .35 * Math.exp(-(((y - lo) / .01) ** 2)) * (al > 0 ? 1 : 0); }
      if (inEye) { const r = Math.hypot(a - .335 + side * .012, y - .035); dark = r < .044 ? .01 : r < .06 ? .45 : 1.25; if (r < .044) dz -= .05; }
      for (const [o, k] of [[.105, .022], [.15, .014]]) { const f = Math.exp(-(((y - (.03 - o * Math.max(0, 1 - (ex * .8) ** 2))) / .013) ** 2)) * smooth(1.2, .8, Math.abs(ex)); dz -= k * f; dark -= f * .22; } // bags under the eyes
      const t = clamp((.14 - y) / .42, 0, 1), tail = y < -.28 ? Math.exp(-(((y + .28) / .055) ** 2)) : smooth(.34, .1, y); dz += (.07 + .19 * t * t + .03 * G(0, y, 0, 0, 1, .06)) * Math.exp(-((x / (.05 + .035 * t)) ** 2)) * tail;
      dz += .085 * G(a, y, .1, -.29, .04, .05); const nos = G(a, y, .052, -.345, .026, .02); dz -= .09 * nos; dark -= .95 * nos;
      dz += .075 * G(a, y, .52, -.13, .15, .09) - .15 * G(a, y, .5, -.5, .13, .2) - .07 * G(a, y, .74, .24, .1, .2);
      const fold = Math.exp(-(((a - (.14 + (-.3 - y) * .48)) / .026) ** 2)) * smooth(-.26, -.34, y) * smooth(-.82, -.62, y); dz -= .045 * fold; dark -= .35 * fold;
      dz += .1 * G(x, y, 0, -.9, .18, .12) - .045 * G(x, y, 0, -.745, .2, .04) - .014 * G(x, y, 0, -.44, .018, .06);
      const wr = smooth(.27, .36, y) * smooth(.68, .52, y) * smooth(.6, .3, a), line = Math.pow(.5 + .5 * Math.sin(y * 68 + Math.cos(x * 5) * 2.4 + noise(x * 9, 3) * 2), 4); dz -= .02 * wr * line; dark -= .3 * wr * line;
      const frown = Math.exp(-(((a - .05) / .014) ** 2)) * smooth(.1, .16, y) * smooth(.34, .24, y); dz -= .03 * frown; dark -= .35 * frown;
      const W = .235 - open * .03, H = .012 + open * .05, m = Math.hypot(x / W, (y + .56) / H), lip = Math.max(0, 1 - (x / (W * 1.12)) ** 2); // mouth
      dz += lip * (.05 * Math.exp(-(((y + .56 - H - .035) / .03) ** 2)) + .06 * Math.exp(-(((y + .56 + H + .04) / .034) ** 2)));
      if (open < .1) { const l = lip * Math.exp(-(((y + .56) / .011) ** 2)); dz -= .05 * l; dark -= .85 * l; } else if (m < 1) { const k = smooth(1, .6, m); dz -= .62 * k * Math.min(1, open * 1.5); dark = mix(dark, 0, smooth(1, .75, m)); }
      const pull = open * lip * Math.pow(.5 + .5 * Math.sin(x * 95 + 1), 5) * smooth(-.36, -.44, y) * smooth(-.9, -.7, y) * (m > 1.05 ? 1 : 0); dz -= .016 * pull; dark -= .28 * pull; // split, puckered lip skin
      const tear = Math.exp(-(((a - (.33 + .03 * Math.sin(y * 7 + side))) / (.02 + .03 * noise(y * 6, side + 4))) ** 2)) * smooth(.0, -.06, y) * smooth(-1, -.45, y + noise(side * 9, 2) * .2); dark -= .62 * tear;
      const cr = Math.abs(noise(x * 3.2 + 11, y * 3.2 + 4) - .5 + (noise(x * 17, y * 17) - .5) * .1), crack = smooth(.018, .004, cr) * smooth(-.15, .1, x + y * .5); dz -= .035 * crack; dark -= .8 * crack;
      const wide = .025 + .5 * Math.max(0, a - W * .7), drop = open * .46 * smooth(-.56 + wide, -.56 - wide, y); y -= drop; px *= 1 - drop * .08; pz -= drop * .16 * front;
    }
    dark = clamp(dark, .005, 1.25); col.push(dark, dark, dark * .98); return V(px * .112 + HEAD.x, y * .15 + HEAD.y, (pz + dz * front) * .128 + HEAD.z);
  });
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return g;
}
function teeth(open) { // long, worn and uneven, set in dark gums
  const out = []; for (const up of [1, -1]) for (let i = 0; i < 9; i++) { const k = i - 4, h = hash(i + 3, up + 5), canine = Math.abs(k) === 2, l = (up > 0 ? .0135 : .011) * (.75 + h * .5) * (canine ? 1.4 : 1), t = new T.CylinderGeometry(canine ? .0004 : .0017, .0026, l, 7); if (up > 0) t.rotateX(Math.PI); t.rotateZ((h - .5) * .3); t.translate(k * .0051, HEAD.y + (up > 0 ? -.0745 - l / 2 : -.094 - .069 * open + l / 2), HEAD.z + .118 - (up < 0 ? .012 * open : 0) - k * k * .0011); const n = t.attributes.position.count, c = []; for (let j = 0; j < n; j++) { const v = .62 + h * .3; c.push(v, v * .93, v * .74); } t.setAttribute('color', new T.Float32BufferAttribute(c, 3)); out.push(t); } return out;
}
function hand(P, d, n, side, claw) { // P wrist, d finger direction, n palm normal
  d = d.clone().normalize(); const s = V(0, 0, 0).crossVectors(d, n).normalize(), out = []; n = V(0, 0, 0).crossVectors(s, d).normalize();
  const at = (a, b, c) => P.clone().addScaledVector(d, a).addScaledVector(s, b).addScaledVector(n, c), L = 1 + claw * .55;
  const palm = new T.SphereGeometry(1, 12, 8); palm.applyMatrix4(new T.Matrix4().makeBasis(d.clone().multiplyScalar(.052), s.clone().multiplyScalar(.043), n.clone().multiplyScalar(.018)).setPosition(at(.04, 0, 0))); if (palm.attributes.position) palm.computeVertexNormals(); out.push(palm);
  for (let k = -1.5; k <= 1.5; k++) { const w = k * (.021 + claw * .008), f = k * claw * .02, l = (1.1 - Math.abs(k + .2) * .13) * L; out.push(tube([at(.07, w, 0), at(.07 + .045 * l, w + f, -.008 * claw), at(.07 + .082 * l, w + f * 1.5, .01 + .012 * claw), at(.07 + .115 * l, w + f * 1.6, .022 + .045 * claw)], [.0125, .0125, .0105, claw ? .002 : .007], 7, 6)); }
  out.push(tube([at(.02, side * .035, 0), at(.05, side * .066, .012), at(.085 * L, side * (.072 + claw * .02), .03)], [.014, .012, claw ? .003 : .008], 5, 6)); return out;
}
function statueGeo(pose, style) {
  const open = pose === 'lunge' ? 1 : pose === 'reach' ? .25 : 0, parts = [headGeo(open)], claw = pose === 'weep' ? 0 : 1;
  const prof = [[0, .52], [.06, .46], [.2, .39], [.45, .3], [.62, .235], [.76, .265], [.88, .27], [.95, .2], [1, .07]];
  const lean = pose === 'lunge' ? .16 : pose === 'reach' ? .05 : 0;
  parts.push(surface(96, 48, (u, v) => { const a = -u * 6.2832; let i = 0; while (i < prof.length - 2 && prof[i + 1][0] < v) i++; const k = (v - prof[i][0]) / (prof[i + 1][0] - prof[i][0]), s = k * k * (3 - 2 * k); let r = mix(prof[i][1], prof[i + 1][1], s); const f = clamp(1 - v * 1.35, .1, 1); r *= 1 + f * (.13 * Math.sin(a * 9 + Math.sin(v * 6) * .9) + .06 * Math.sin(a * 17 - v * 7) + .04 * Math.sin(a * 5 + v * 9)); if (v > .58 && v < .64) r += .014; const wide = 1 + .22 * clamp((v - .6) * 4, 0, 1); return V(Math.cos(a) * r * wide, v * 1.53, Math.sin(a) * r * .84 - lean * (1 - v) * .6); }));
  parts.push(tube([V(0, 1.44, 0), V(0, 1.52, .015), V(0, 1.62, .03)], [.085, .056, .06], 6, 14));
  for (const s of [-1, 1]) {
    const sh = V(s * .27, 1.38, 0); let el, wr, d, n;
    if (pose === 'weep') { el = V(s * .33, 1.17, .22); wr = V(s * .105, 1.5, .235); d = V(-s * .22, 1, .03); n = V(0, 0, -1); }
    else if (pose === 'reach') { el = V(s * .38, 1.2, .24); wr = V(s * .2, 1.33, .62); d = V(-s * .1, .22, 1); n = V(0, -1, .2); }
    else { el = V(s * .5, 1.45, .2); wr = V(s * .33, 1.66, .56); d = V(-s * .22, .3, 1); n = V(0, -1, .3); }
    const m1 = sh.clone().lerp(el, .5).add(V(s * .015, .01, 0)), m2 = el.clone().lerp(wr, .55);
    parts.push(tube([sh, m1, el, m2, wr], [.075, .062, .05, .044, .027], 18, 12));
    parts.push(tube([sh.clone().add(V(-s * .04, .02, 0)), m1, el.clone().add(V(0, -.02, 0)), m2.clone().add(V(0, -.035, 0))], [.1, .1, .105, .125], 16, 26, .1));
    const drop = m2.clone().add(V(0, -.1, 0)); parts.push(tube([el.clone().add(V(0, -.04, 0)), drop, drop.clone().add(V(0, -.24, -.02))], [.07, .085, .015], 8, 18, .16));
    parts.push(...hand(wr, d, n, -s, claw));
  }
  if (open > .5) parts.push(...teeth(open));
  if (style === 'veil') {
    parts.push(surface(44, 26, (u, v) => { const a = (.62 + (1 - u) * 5.04) + Math.PI / 2; const e = Math.min(u, 1 - u); const pr = [[.004, .195], [.1, .175], [.155, .07], [.165, -.05], [.17, -.16], [.24, -.27], [.33, -.4], [.36, -.62]]; const k = v * 7, i = Math.min(6, k | 0), f = k - i, r = mix(pr[i][0], pr[i + 1][0], f), y = mix(pr[i][1], pr[i + 1][1], f); const w = 1 + v * .08 * Math.sin(a * 11 + v * 4); return V(Math.cos(a) * r * w * (1 + v * .1), HEAD.y + y + .01 * Math.sin(a * 7) * v, HEAD.z - .02 + Math.sin(a) * r * w * (v > .6 ? .92 : 1.06) + (e < .04 ? .012 : 0)); }));
  } else {
    parts.push(surface(150, 34, (u, v) => { const a = -u * 6.283, b = v * 1.75, r = 1.13 + .035 * Math.sin(a * 11 + Math.sin(b * 5) * 1.6) + .02 * Math.sin(a * 31 + Math.sin(b * 7) * 2); const back = Math.sin(a) < 0 ? 1.12 : .96; return V(Math.cos(a) * Math.sin(b) * .122 * r, HEAD.y + .012 + Math.cos(b) * .165 * r, HEAD.z - .022 + Math.sin(a) * Math.sin(b) * .13 * r * back - (Math.sin(a) > 0 ? v * v * .09 : 0)); }));
  }
  if (style === 'wing') for (const s of [-1, 1]) {
    const up = pose === 'weep' ? 0 : .35, tip = V(s * (.5 + up * .5), 1.72 + up * .7, -.34), el = V(s * .34, 1.8 + up * .5, -.34); parts.push(tube([V(s * .1, 1.3, -.2), el, tip], [.07, .055, .03], 10, 10));
    for (const [n, l0, l1, w, z] of [[10, 1.1, .75, .062, -.36], [9, .62, .45, .055, -.33], [8, .32, .24, .048, -.3]]) for (let i = 0; i < n; i++) { const t = i / (n - 1), b = V(s * .1, 1.36, z).lerp(t < .5 ? el : tip, t < .5 ? t * 2 : 1); if (t >= .5) b.copy(el).lerp(tip, t * 2 - 1); b.z = z - .02 * (i % 2); const L = mix(l1, l0, t), an = s * mix(.03, .28 + up * .7, t), f = new T.SphereGeometry(1, 8, 10); f.scale(w, L / 2, .014); f.translate(0, -L / 2 + .03, 0); f.rotateZ(an); f.translate(b.x, b.y, b.z); f.computeVertexNormals(); parts.push(f); }
  }
  if (style === 'horn') for (const s of [-1, 1]) { const b = V(s * .07, HEAD.y + .13, HEAD.z - .02), P = [b, V(s * .2, b.y + .16, -.03), V(s * .34, b.y + .34, .02), V(s * .3, b.y + .6, .1)]; parts.push(tube(P, [.032, .027, .02, .004], 14, 8)); for (const [p, q] of [[P[1], V(s * .08, .2, .1)], [P[2], V(s * .2, .16, -.02)], [P[2], V(s * -.06, .2, .14)]]) parts.push(tube([p, p.clone().addScaledVector(q, .6).add(V(s * .02, 0, 0)), p.clone().add(q)], [.02, .014, .003], 6, 6)); }
  const g = merge(parts), p = g.attributes.position, c = g.attributes.color, nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { // weathering: stains, damp, moss; upper body leans into the lunge
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), st = .52 + .62 * fbm(x * 5 + z * 4 + 7, y * 2.4), str = .78 + .22 * noise(x * 24 + z * 19, y * 1.3), k = c.getX(i) * st * str * (.62 + .38 * clamp(y * 1.6, 0, 1));
    const m = clamp((fbm(x * 6 + 3, z * 6 + y * 3) - .48) * 4, 0, 1) * clamp(nn.getY(i) * 1.2 + (.6 - y), 0, .8); c.setXYZ(i, k * mix(1, .5, m), k * mix(1, .66, m), k * mix(.97, .3, m)); if (lean && y > .9) p.setZ(i, z + lean * (y - .9) * .8);
  }
  return g;
}

// ---------- scene ----------
const view = $('view');
let gl; try { gl = new T.WebGLRenderer({ canvas: view, antialias: !touch, powerPreference: 'high-performance' }); } catch (e) { $('start').textContent = 'This browser can’t show 3D graphics'; throw e; }
let pr = Math.min(devicePixelRatio || 1, touch ? 1.25 : 1.5); gl.setPixelRatio(pr);
gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
const FOG = new T.Color('#0c141a'), scene = new T.Scene(); scene.background = FOG; scene.fog = new T.FogExp2(FOG, .043);
const cam = new T.PerspectiveCamera(72, 1, .06, 90); cam.rotation.order = 'YXZ'; scene.add(cam);
const size = () => { const w = innerWidth || 1, h = innerHeight || 1; gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 84 : 72; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();
const hemi = new T.HemisphereLight('#6f8ca6', '#171b18', .85), moon = new T.DirectionalLight('#8fb0cc', .75); moon.position.set(-30, 60, -40); scene.add(hemi, moon);
const torch = new T.SpotLight('#ffe9c8', 0, 55, .66, .5, 1); torch.castShadow = true; torch.shadow.mapSize.set(touch ? 512 : 1024, touch ? 512 : 1024); torch.shadow.bias = -.0012; torch.shadow.normalBias = .03; torch.shadow.camera.near = .3; torch.shadow.camera.far = 34; torch.map = cookie; scene.add(torch, torch.target);
const lamps = [0, 1].map(() => { const l = new T.PointLight('#ff9a3c', 0, 13, 1.6); scene.add(l); return l; });
const sky = new T.Mesh(new T.SphereGeometry(80, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { f: { value: FOG }, dawn: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 f;varying vec3 d;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h(i),h(i+vec2(1,0)),q.x),mix(h(i+vec2(0,1)),h(i+1.),q.x),q.y);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 m=normalize(vec3(-.35,.62,-.7));float a=dot(v,m);vec2 p=v.xz/(y+.25)*2.2;float c=n(p)*.6+n(p*2.3)*.3+n(p*5.)*.1;vec3 s=mix(f,vec3(.022,.04,.06),smoothstep(0.,.5,y));s+=vec3(.05,.075,.095)*smoothstep(.35,.8,c)*smoothstep(.1,.6,y);s+=vec3(.2,.28,.33)*pow(max(a,0.),18.)*.5*(.5+c);s+=vec3(.85,.9,.86)*smoothstep(.9975,.9982,a)*(.55+.45*n(v.xy*40.))*(1.-.6*smoothstep(.4,.75,c));gl_FragColor=vec4(s,1.);
#include <colorspace_fragment>
}` })); sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

const barkM = new T.MeshStandardMaterial({ map: tex(barkC, true, 1, 1), bumpMap: tex(barkC, false, 1, 1), bumpScale: 3, roughness: .95, color: '#a49c92' });
const leafM = new T.MeshStandardMaterial({ map: tex(needles), alphaTest: .4, side: T.DoubleSide, roughness: 1 });
const fernM = new T.MeshStandardMaterial({ map: tex(fern), alphaTest: .4, side: T.DoubleSide, roughness: 1 });
const stoneM = new T.MeshStandardMaterial({ map: tex(stoneC, true, 1), bumpMap: tex(stoneC, false, 1), bumpScale: 2.2, roughness: .86, vertexColors: true, side: T.DoubleSide, color: '#a6aaa6' });
const darkM = stoneM.clone(); darkM.color.set('#5b5552'); darkM.roughness = .6;
const plainM = new T.MeshStandardMaterial({ map: stoneM.map, bumpMap: stoneM.bumpMap, bumpScale: 1.6, roughness: .9, color: '#8f948e' });
const ironM = new T.MeshStandardMaterial({ color: '#23262a', roughness: .5, metalness: .7 });

// ---------- world ----------
const WORLD = 81, START = V(0, 0, 66), GATE = V(0, 0, -78), trees = [], grid = new Map(), CELL = 6, chunks = [];
const key = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
const solid = (x, z, r, see = true) => { const o = { x, z, r, see }; const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); return o; };
const near = (x, z, f) => { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = grid.get((i + a) + ',' + (j + b)); if (l) for (const o of l) f(o); } };
const spots = []; { let tries = 0; while (spots.length < 9 && tries++ < 4000) { const a = R(0, 6.283), d = Math.sqrt(rnd()) * 66, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x - START.x, z - START.z) > 20 && Math.hypot(x - GATE.x, z - GATE.z) > 22 && spots.every(s => Math.hypot(s.x - x, s.z - z) > 27 - tries / 400)) spots.push({ x, z }); } }

function buildWorld() {
  const g = new T.PlaneGeometry(210, 210, 150, 150); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const ground = new T.Mesh(g, new T.MeshStandardMaterial({ map: tex(groundC, true, 52), bumpMap: tex(groundC, false, 52), bumpScale: 2.5, roughness: 1, color: '#b0aaa0' })); ground.receiveShadow = true; scene.add(ground);
  const kinds = [deadTree(), deadTree(), deadTree(), pine(), pine()], place = new Map(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler();
  const put = (kind, x, z, s, tilt = .06, dy = 0) => { const c = Math.floor(x / 24) + ',' + Math.floor(z / 24) + ',' + kind; if (!place.has(c)) place.set(c, []); E.set(R(-tilt, tilt), R(0, 6.283), R(-tilt, tilt)); place.get(c).push(M.clone().compose(V(x, height(x, z) + dy, z), Q.setFromEuler(E), V(s, s * R(.9, 1.15), s))); };
  const clear = (x, z) => spots.every(s => Math.hypot(s.x - x, s.z - z) > 5.2) && Math.hypot(x - START.x, z - START.z) > 5 && !(Math.abs(x) < 5.5 && z < -66);
  for (let i = 0; i < 9000 && trees.length < 1050; i++) { const a = R(0, 6.283), d = Math.sqrt(rnd()) * 83, x = Math.cos(a) * d, z = Math.sin(a) * d; let ok = clear(x, z); if (ok) near(x, z, o => { if (Math.hypot(o.x - x, o.z - z) < 2.9) ok = false; }); if (!ok) continue; const k = noise(x * .05 + 9, z * .05) > .5 ? 3 + (rnd() * 2 | 0) : rnd() * 3 | 0, s = R(.8, 1.35); trees.push(solid(x, z, kinds[k].r * s * 1.15)); put(k, x, z, s); }
  for (let i = 0; i < 620; i++) { const a = R(0, 6.283), d = R(83.5, 97), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 4 && z < 0) continue; put(rnd() * 5 | 0, x, z, R(1, 1.5)); }
  for (let i = 0; i < 4200; i++) { const a = R(0, 6.283), d = Math.sqrt(rnd()) * 86, x = Math.cos(a) * d, z = Math.sin(a) * d; if (noise(x * .13, z * .13 + 5) > .42) put('fern', x, z, R(.5, 1.25), .12); }
  for (let i = 0; i < 420; i++) { const a = R(0, 6.283), d = Math.sqrt(rnd()) * 82, x = Math.cos(a) * d, z = Math.sin(a) * d, s = R(.12, .5); if (clear(x, z)) put('rock', x, z, s, .5); }
  const fg = merge([0, 1, 2].map(i => { const q = new T.PlaneGeometry(1, .8); q.translate(0, .36, 0); q.rotateY(i * 1.05); return q; }));
  const rg = new T.IcosahedronGeometry(1, 3); { const q = rg.attributes.position; for (let i = 0; i < q.count; i++) { const v = V(q.getX(i), q.getY(i), q.getZ(i)), k = .72 + .55 * noise(v.x * 1.6 + 5, v.y * 1.6 + v.z * 1.3 + 5); q.setXYZ(i, v.x * k * 1.2, v.y * k * .7, v.z * k); } rg.computeVertexNormals(); }
  for (const [c, list] of place) { const k = c.split(',')[2], kind = kinds[k]; const add = (geo, mat, cast) => { const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); chunks.push(m); }; if (k === 'fern') add(fg, fernM, false); else if (k === 'rock') add(rg, plainM, true); else { add(kind.wood, barkM, true); if (kind.leaf) add(kind.leaf, leafM, true); } }
}
const box = (w, h, d, x, y, z, m = plainM) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; return b; };
const glow = (c, s, o = 1) => { const m = new T.Sprite(new T.SpriteMaterial({ map: glowT, color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.scale.setScalar(s); return m; };
const shrines = [];
function buildShrines() {
  const wax = new T.MeshStandardMaterial({ color: '#e8dcbc', roughness: .5, emissive: '#3a2408' });
  const roof = new T.CylinderGeometry(.001, .78, .5, 4, 1); roof.rotateY(Math.PI / 4);
  for (const s of spots) {
    const g = new T.Group(); g.position.set(s.x, height(s.x, s.z) - .06, s.z); g.rotation.y = R(0, 6.28);
    g.add(box(1.5, .22, 1.5, 0, .1, 0), box(1.1, .2, 1.1, 0, .3, 0), box(.72, .62, .72, 0, .7, 0), box(1, .1, 1, 0, 1.05, 0), box(1.02, .1, 1.02, 0, 1.75, 0));
    for (const x of [-.4, .4]) for (const z of [-.4, .4]) g.add(box(.1, .62, .1, x, 1.4, z)); const r = new T.Mesh(roof, plainM); r.position.y = 2.04; r.castShadow = true; g.add(r);
    for (const [x, z, h] of [[0, 0, .3], [-.13, .08, .18], [.12, .1, .13], [.08, -.13, .21]]) { const c = new T.Mesh(new T.CylinderGeometry(.036, .042, h, 10), wax); c.position.set(x, 1.1 + h / 2, z); g.add(c); }
    const wisp = glow('#7fc4e8', 1.1, .8), halo = glow('#5b9cc0', 5, .28); wisp.position.y = 1.5; halo.position.y = 1.7; g.add(wisp, halo); scene.add(g);
    shrines.push({ x: s.x, z: s.z, y: g.position.y, g, wisp, halo, on: false, lit: false, p: 0, body: solid(s.x, s.z, .8, false) });
  }
}
const gate = { open: 0, leaves: [], light: glow('#ffc488', 9, 0) };
function buildGate() {
  const g = new T.Group(); g.position.set(GATE.x, height(GATE.x, GATE.z), GATE.z);
  for (const s of [-1, 1]) {
    g.add(box(.8, 4, .8, s * 2, 1.7, 0), box(1.05, .2, 1.05, s * 2, 3.75, 0), box(12, 2.6, .5, s * 8.2, .9, 0)); for (let i = 0; i < 13; i++) solid(GATE.x + s * (2 + i), GATE.z, .5);
    const leaf = new T.Group(); leaf.position.set(s * 1.6, 0, 0); for (let i = 0; i < 9; i++) { const h = 2.7 + Math.sin(i / 8 * 1.57) * .7, x = -s * (.06 + i * .185); const b = new T.Mesh(new T.CylinderGeometry(.022, .022, h, 6), ironM); b.position.set(x, h / 2, 0); const t = new T.Mesh(new T.ConeGeometry(.05, .2, 5), ironM); t.position.set(x, h + .08, 0); b.castShadow = t.castShadow = true; leaf.add(b, t); } for (const y of [.35, 1.5, 2.5]) leaf.add(box(1.6, .06, .05, -s * .8, y, 0, ironM)); g.add(leaf); gate.leaves.push([leaf, s]);
  }
  gate.light.position.set(0, 2, -4); g.add(gate.light); scene.add(g); gate.body = solid(GATE.x, GATE.z, 1.7, false);
}
const mist = []; function buildMist() { for (let i = 0; i < 30; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: mistT, color: '#7d95a3', transparent: true, opacity: .13, depthWrite: false, rotation: R(-.3, .3) })); m.scale.set(R(9, 16), R(3, 5), 1); m.position.set(R(-32, 32), 0, R(-32, 32)); m.userData.v = R(-.3, .3); scene.add(m); mist.push(m); } }
const dustG = new T.BufferGeometry(); { const a = []; for (let i = 0; i < 260; i++) a.push(R(-7, 7), R(-3, 3), R(-7, 7)); dustG.setAttribute('position', new T.Float32BufferAttribute(a, 3)); }
const dust = new T.Points(dustG, new T.PointsMaterial({ map: glowT, size: .035, transparent: true, opacity: .4, color: '#cfc6ae', depthWrite: false, blending: T.AdditiveBlending })); dust.frustumCulled = false; scene.add(dust);

// ---------- statues ----------
const geos = {}, POSES = ['weep', 'reach', 'lunge'], statues = [];
class Statue {
  constructor(style) { this.style = style; this.hunter = style === 'horn'; this.g = new T.Group(); this.m = new T.Mesh(geos[style + 'weep'], this.hunter ? darkM : stoneM); this.m.castShadow = this.m.receiveShadow = true; this.g.add(this.m); this.h = this.hunter ? 1.36 : R(1, 1.12); this.g.scale.setScalar(this.h); if (this.hunter) for (const s of [-1, 1]) { const e = glow('#ff3a14', .11); e.position.set(s * .043, HEAD.y + .02, HEAD.z + .17); this.g.add(e); } scene.add(this.g); this.x = this.z = 0; this.phase = R(0, 6); this.bias = R(-.5, .5); this.reset(); }
  reset() { this.stun = 0; this.moved = 0; this.wait = 0; this.seen = false; this.m.castShadow = true; this.step = 0; this.pose('weep'); this.g.visible = true; }
  pose(p) { if (this.p !== p) { this.p = p; this.m.geometry = geos[this.style + p]; } }
  at(x, z) { this.x = x; this.z = z; this.sync(); }
  sync() { this.g.position.set(this.x, height(this.x, this.z) - .05, this.z); }
}
function buildStatues() { for (const s of ['veil', 'wing', 'horn']) for (const p of POSES) geos[s + p] = statueGeo(p, s); for (let i = 0; i < 11; i++) statues.push(new Statue(i === 10 ? 'horn' : i % 2 ? 'wing' : 'veil')); }
const blocked = (ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, n = Math.ceil(L / 5); for (let i = 0; i <= n; i++) { const x = ax + dx * i / n, z = az + dz * i / n; let hit = false; near(x, z, o => { if (hit || !o.see) return; const t = clamp(((o.x - ax) * dx + (o.z - az) * dz) / (L * L), 0, 1); if (t * L < .5 || (1 - t) * L < .4) return; if (Math.hypot(ax + dx * t - o.x, az + dz * t - o.z) < o.r * .85) hit = true; }); if (hit) return true; } return false; };
const tmp = V(0, 0, 0);
function inView(s) { // on screen, close enough to make out, and not wholly behind trunks
  const d = Math.hypot(s.x - P.x, s.z - P.z); if (d > 34) return false; const y = s.g.position.y, px = (P.z - s.z) / (d || 1), pz = (s.x - P.x) / (d || 1);
  for (const [o, h] of [[0, 1.7], [-.42, 1], [.42, 1], [0, .3], [-.3, 1.6], [.3, 1.6]]) { const x = s.x + px * o, z = s.z + pz * o; tmp.set(x, y + h * s.h, z).project(cam); if (tmp.z < 1 && Math.abs(tmp.x) < 1.03 && Math.abs(tmp.y) < 1.05 && !blocked(P.x, P.z, x, z)) return true; } return false;
}
function pushOut(o, r, self) { near(o.x, o.z, c => { if (c.off) return; const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz) || .01, m = r + c.r; if (d < m) { o.x += dx / d * (m - d); o.z += dz / d * (m - d); } }); if (self !== undefined) for (const s of statues) if (s !== self && s.g.visible) { const dx = o.x - s.x, dz = o.z - s.z, d = Math.hypot(dx, dz) || .01, m = r + .42; if (d < m) { o.x += dx / d * (m - d); o.z += dz / d * (m - d); } } }
function placeFar(s, lo, hi) { for (let i = 0; i < 60; i++) { const a = R(0, 6.283), d = R(lo, hi), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (Math.hypot(x, z) > WORLD - 4) continue; s.at(x, z); pushOut(s, .4, s); s.sync(); s.g.rotation.y = Math.atan2(P.x - s.x, P.z - s.z); if (!inView(s)) return; } }

// ---------- audio (all synthesised) ----------
let A = null; const S = {};
function initAudio() {
  if (A) { A.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; A = new C();
  const out = A.createGain(), comp = A.createDynamicsCompressor(); out.gain.value = +$('vol').value; out.connect(comp).connect(A.destination); S.out = out;
  const nb = A.createBuffer(1, A.sampleRate * 3, A.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; S.nb = nb;
  const loop = (type, f, q, v) => { const n = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); n.buffer = nb; n.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = v; n.connect(b).connect(g); n.start(0, Math.random() * 3); return [g, b]; };
  const [w, wf] = loop('bandpass', 320, .7, .11); w.connect(out); const l = A.createOscillator(), lg = A.createGain(); l.frequency.value = .09; lg.gain.value = 170; l.connect(lg).connect(wf.frequency); l.start();
  S.drone = A.createGain(); S.drone.gain.value = 0; const df = A.createBiquadFilter(); df.frequency.value = 170; S.drone.connect(df).connect(out); for (const f of [41, 43.4, 58.1, 61.5]) { const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(S.drone); o.start(); }
  S.scrapes = [0, 1, 2].map(() => { const [g, b] = loop('bandpass', 240, 1.6, 0), [g2] = loop('highpass', 2600, .5, .12), p = A.createStereoPanner(), m = A.createGain(); m.gain.value = 0; g.gain.value = 1.4; g.connect(m); g2.connect(m); m.connect(p).connect(out); return { m, p, b }; });
}
function hit({ f = 200, f2 = f, t = .2, v = .3, type = 'sine', n = 0, nf = 800, pan = 0, at = 0, q = 1 }) { if (!A) return; const s = A.currentTime + at, g = A.createGain(), p = A.createStereoPanner(); p.pan.value = pan; g.gain.setValueAtTime(.0001, s); g.gain.linearRampToValueAtTime(v, s + .006); g.gain.exponentialRampToValueAtTime(.0001, s + t); g.connect(p).connect(S.out); if (n) { const b = A.createBufferSource(), k = A.createBiquadFilter(); b.buffer = S.nb; k.type = 'bandpass'; k.frequency.value = nf; k.Q.value = q; b.connect(k).connect(g); b.start(s, Math.random() * 2); b.stop(s + t); } else { const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(10, f2), s + t); o.connect(g); o.start(s); o.stop(s + t); } }
const sfx = {
  step: r => { hit({ n: 1, nf: R(240, 420), t: .13, v: r ? .5 : .28 }); hit({ n: 1, nf: R(1800, 3200), t: .09, v: r ? .16 : .09, at: .03 }); },
  twig: () => { const p = R(-1, 1); for (let i = 0; i < 3; i++) hit({ n: 1, nf: R(1200, 2600), t: .04, v: .22, pan: p, at: i * R(.03, .09), q: 3 }); },
  click: () => { hit({ n: 1, nf: 3400, t: .03, v: .4, q: 4 }); hit({ n: 1, nf: 2200, t: .03, v: .3, q: 4, at: .07 }); },
  light: () => { hit({ n: 1, nf: 900, t: .7, v: .5 }); [294, 440, 587].forEach((f, i) => hit({ f, t: 2.4, v: .09, at: .1 + i * .13 })); hit({ f: 62, f2: 38, t: 2.6, v: .5, at: .5 }); },
  flare: () => { hit({ f: 900, f2: 5200, t: .16, v: .13, type: 'triangle' }); hit({ n: 1, nf: 1600, t: .7, v: .9, at: .1, q: .5 }); },
  sting: () => { for (const f of [311, 330, 466, 494, 698]) hit({ f, f2: f * .97, t: 1.1, v: .1, type: 'sawtooth' }); hit({ f: 80, f2: 34, t: .8, v: .7 }); },
  beat: v => { hit({ f: 58, f2: 34, t: .16, v }); hit({ f: 50, f2: 30, t: .18, v: v * .7, at: .2 }); },
  gate: () => { for (let i = 0; i < 6; i++) hit({ f: R(120, 190), f2: R(260, 420), t: R(.5, 1), v: .1, type: 'sawtooth', at: i * .4 }); hit({ f: 50, f2: 28, t: 2, v: .7 }); },
  thud: pan => { hit({ f: 74, f2: 30, t: .28, v: .5, pan }); hit({ n: 1, nf: 420, t: .2, v: .3, pan }); },
  scream: () => { for (let i = 0; i < 8; i++) { const f = R(420, 1500); hit({ f, f2: f * R(1.2, 1.9), t: R(.9, 1.4), v: .16, type: i % 2 ? 'square' : 'sawtooth', at: i * .012 }); } hit({ n: 1, nf: 1900, t: 1.3, v: 1.4, q: .6 }); hit({ f: 95, f2: 28, t: 1.4, v: 1 }); hit({ n: 1, nf: 300, t: .6, v: 1, at: 1.1 }); }
};

// ---------- input ----------
const P = { x: 0, z: 0, yaw: 0, pitch: 0, breath: 1, bob: 0, tired: false, vx: 0, vz: 0 }, keys = {}, stick = { x: 0, y: 0, id: null }; let run = false, using = false, locked = false, drag = null, state = 'load';
const look = (dx, dy, k) => { const s = +$('sens').value * k; P.yaw -= dx * s; P.pitch = clamp(P.pitch - dy * s, -1.35, 1.35); };
const lock = () => { if (touch || !view.requestPointerLock) return; try { const p = view.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } };
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === view; if (was && !locked && state === 'play') pause(); });
document.addEventListener('mousemove', e => { if (state === 'play' && locked) look(clamp(e.movementX, -250, 250), clamp(e.movementY, -250, 250), .0021); });
addEventListener('keydown', e => { if (state !== 'play') return; if (e.code === 'Escape' || e.code === 'KeyP') { pause(); return; } if (/^(Key|Arrow|Space|Shift)/.test(e.code) && !e.metaKey && !e.ctrlKey) e.preventDefault(); keys[e.code] = true; if (e.code === 'KeyF' && !e.repeat) flare(); });
addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (state === 'play') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('pointerdown', e => {
  if (state !== 'play') return; view.focus();
  if (e.pointerType === 'mouse') { if (locked) flare(); else { lock(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; } return; }
  try { view.setPointerCapture(e.pointerId); } catch (_) { } if (e.clientX < innerWidth * .45 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; const k = $('stick'); k.hidden = false; k.style.left = e.clientX + 'px'; k.style.top = e.clientY + 'px'; } else drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', e => { if (e.pointerId === stick.id) { let x = (e.clientX - stick.ox) / 50, y = (e.clientY - stick.oy) / 50; const l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; $('stick').firstChild.style.transform = `translate(${stick.x * 36}px,${stick.y * 36}px)`; } else if (drag && e.pointerId === drag.id && !locked && state === 'play') { look(e.clientX - drag.x, e.clientY - drag.y, .0048); drag.x = e.clientX; drag.y = e.clientY; } });
const lift = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').hidden = true; } if (drag && e.pointerId === drag.id) drag = null; }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
for (const [id, f] of [['tRun', v => run = v], ['tUse', v => using = v]]) { $(id).addEventListener('pointerdown', e => { e.preventDefault(); f(true); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(n, () => f(false)); }
$('tFlare').addEventListener('pointerdown', () => flare()); $('tPause').addEventListener('click', () => pause());
if (touch) { $('touch').hidden = false; $('keys').hidden = true; $('tkeys').hidden = false; $('useText').textContent = 'Hold Light to light the candle'; }
const save = (k, v) => { try { localStorage.setItem('stillwood.' + k, v); } catch (e) { } }, load = k => { try { return localStorage.getItem('stillwood.' + k); } catch (e) { return null; } };
const expose = () => { gl.toneMappingExposure = 1.55 * $('bright').value; };
for (const k of ['sens', 'vol', 'bright']) { const v = load(k); if (v !== null && isFinite(v)) $(k).value = v; $(k).addEventListener('input', () => { save(k, $(k).value); if (k === 'vol' && A) S.out.gain.value = +$(k).value; expose(); }); } expose();

// ---------- game ----------
const W = { t: 0, lit: 0, flick: 0, nextFlick: 20, flare: 1, burst: 0, sting: 0, beat: 0, twig: 8, end: 0, killer: null, shake: 0, fear: 0 };
const NEED = 5, active = () => shrines.filter(s => s.on); let msgT = 0;
const say = (t, d = 4.5) => { $('msg').textContent = t; $('msg').style.opacity = 1; msgT = d; };
$('candles').innerHTML = '<b></b>'.repeat(NEED);
const show = id => { for (const k of ['title', 'pause', 'dead', 'won']) $(k).hidden = k !== id; $('hud').hidden = !!id; };
function begin() {
  initAudio(); Object.assign(P, { x: START.x, z: START.z, yaw: 0, pitch: 0, breath: 1, tired: false, bob: 0, vx: 0, vz: 0 }); Object.assign(W, { t: 0, lit: 0, flick: 0, nextFlick: 22, flare: 1, burst: 0, sting: 0, twig: 8, end: 0, killer: null, shake: 0, fear: 0 }); run = using = false; for (const k in keys) keys[k] = false;
  const pool = shrines.slice().sort(() => rnd() - .5); shrines.forEach(s => { s.on = false; }); pool.forEach((s, i) => { s.on = i < NEED; s.lit = false; s.p = 0; s.g.visible = s.on; s.body.off = !s.on; s.wisp.material.color.set('#7fc4e8'); s.halo.material.color.set('#5b9cc0'); });
  gate.open = 0; gate.body.off = false; gate.leaves.forEach(([l]) => l.rotation.y = 0); gate.light.material.opacity = 0; $('black').style.opacity = 0; $('candles').querySelectorAll('b').forEach(b => b.className = '');
  camera(0); statues.forEach((s, i) => { s.reset(); s.g.visible = i < 3; }); statues.slice(0, 3).forEach((s, i) => { const a = [-.55, .1, .6][i]; s.at(P.x - Math.sin(a) * (13 + i * 4), P.z - Math.cos(a) * (13 + i * 4)); pushOut(s, .4, s); s.sync(); s.g.rotation.y = R(0, 6); s.wait = 7 + i * 4; });
  state = 'play'; show(null); view.focus(); lock(); say('Follow the blue lights');
}
function pause() { state = 'pause'; show('pause'); if (document.pointerLockElement) document.exitPointerLock(); if (A) A.suspend(); }
$('start').onclick = begin; $('again').onclick = begin; $('again2').onclick = begin; $('resume').onclick = () => { if (A) A.resume(); state = 'play'; show(null); view.focus(); lock(); };
function flare() { if (state !== 'play' || W.flare < 1) return; W.flare = 0; W.burst = 1; W.flick = 0; sfx.flare(); const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); for (const s of statues) { if (!s.g.visible) continue; const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz); if (d < 17 && (dx * fx + dz * fz) / (d || 1) > .78) s.stun = 4.5; } }
function die(s) { if (state !== 'play') return; state = 'dying'; W.end = 0; W.killer = s; s.pose('lunge'); $('hud').hidden = true; sfx.scream(); W.shake = 1; }
function finish() { state = 'over'; if (document.pointerLockElement) document.exitPointerLock(); $('deadText').textContent = (W.killer.hunter ? 'The horned one doesn’t stop when you look at it. Run, or hit it with a flare. ' : 'They move when they’re off screen, behind a trunk, or when your torch cuts out. ') + `You lit ${W.lit} of ${NEED} candles.`; $('black').style.opacity = 0; show('dead'); $('again').focus(); quiet(); }
function win() { state = 'over'; const t = Math.round(W.t), f = s => `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`, b = +load('best') || 0; if (!b || t < b) save('best', t); if (document.pointerLockElement) document.exitPointerLock(); $('wonText').textContent = `Out in ${f(t)}. ` + (b && b <= t ? `Your best is ${f(b)}.` : 'That’s your best time.'); show('won'); $('again2').focus(); quiet(); }
function quiet() { if (A) { S.scrapes.forEach(c => c.m.gain.setTargetAtTime(0, A.currentTime, .1)); S.drone.gain.setTargetAtTime(.02, A.currentTime, .3); } $('fear').style.opacity = 0; }
function lightCandle(s) {
  s.lit = true; W.lit++; sfx.light(); s.wisp.material.color.set('#ffb056'); s.halo.material.color.set('#e07820'); $('candles').children[W.lit - 1].className = 'on'; W.flare = 1;
  const n = Math.min(10, 3 + Math.round(W.lit * 1.4)); for (let i = 0; i < n; i++) if (!statues[i].g.visible) { statues[i].reset(); statues[i].g.visible = true; placeFar(statues[i], 22, 32); statues[i].wait = R(1, 5); }
  if (W.lit === 3) { const h = statues[10]; h.reset(); placeFar(h, 30, 38); h.g.visible = true; h.wait = 2; h.pose('reach'); say('Something else is walking now. It doesn’t care if you look.', 6); }
  else if (W.lit === NEED) { gate.body.off = true; sfx.gate(); say('The north gate is open. Run.', 6); }
  else say(W.lit === 1 ? 'They noticed' : `${NEED - W.lit} candles left`);
}
function camera(dt) {
  const y = height(P.x, P.z) + 1.66, amp = calm ? 0 : 1; P.cy = P.cy === undefined || !dt ? y : mix(P.cy, y, Math.min(1, dt * 12)); const sh = calm ? 0 : W.shake * .05;
  cam.position.set(P.x + Math.cos(P.yaw) * Math.cos(P.bob) * .022 * amp, P.cy + Math.sin(P.bob * 2) * .034 * amp, P.z - Math.sin(P.yaw) * Math.cos(P.bob) * .022 * amp); cam.rotation.set(P.pitch + (Math.random() - .5) * sh, P.yaw + (Math.random() - .5) * sh, Math.cos(P.bob) * .004 * amp + (Math.random() - .5) * sh); cam.updateMatrixWorld();
}
const aim = V(0, 0, 0), fwd = V(0, 0, 0), right = V(0, 0, 0);
function torchFollow(dt, power) { cam.getWorldDirection(fwd); right.set(1, 0, 0).applyQuaternion(cam.quaternion); torch.position.copy(cam.position).addScaledVector(right, .22).addScaledVector(fwd, -.05); torch.position.y -= .2; aim.lerp(fwd, dt ? Math.min(1, dt * 14) : 1); torch.target.position.copy(cam.position).addScaledVector(aim, 10); torch.target.updateMatrixWorld(); torch.intensity = power; dust.material.opacity = power > 1 ? .4 : .06; }

function movePlayer(dt) {
  let x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, z = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + stick.y; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  const want = (keys.ShiftLeft || keys.ShiftRight || run) && l > .3 && z < .5, fast = want && !P.tired; P.breath = clamp(P.breath + (fast ? -dt / 6 : dt / (l > .1 ? 9 : 6)), 0, 1); if (P.breath <= 0) P.tired = true; if (P.tired && P.breath > .35) P.tired = false;
  const sp = fast ? 5.7 : 3.3, c = Math.cos(P.yaw), s = Math.sin(P.yaw), k = Math.min(1, dt * 9); P.vx = mix(P.vx, (x * c + z * s) * sp, k); P.vz = mix(P.vz, (z * c - x * s) * sp, k);
  const ox = P.x, oz = P.z; P.x += P.vx * dt; P.z += P.vz * dt; pushOut(P, .32, null); const d = Math.hypot(P.x, P.z); if (d > WORLD) { P.x *= WORLD / d; P.z *= WORLD / d; }
  const went = Math.hypot(P.x - ox, P.z - oz), before = Math.floor(P.bob / Math.PI); P.bob += went * (fast ? 1.75 : 2.1); if (Math.floor(P.bob / Math.PI) !== before) sfx.step(fast);
}
function moveStatues(dt) {
  const dark = W.flick > 0; let nearest = 99; const noisy = []; let hunting = 0;
  for (const s of statues) {
    if (!s.g.visible) continue; const dx = P.x - s.x, dz = P.z - s.z, d = Math.hypot(dx, dz); s.stun = Math.max(0, s.stun - dt); s.wait = Math.max(0, s.wait - dt); const vis = inView(s), seen = vis && !dark;
    if (seen && !s.seen && s.moved > 1 && d < 7 && W.sting <= 0) { sfx.sting(); W.sting = 7; W.shake = Math.max(W.shake, .35); } if (seen) s.moved = 0; s.seen = seen; nearest = Math.min(nearest, d);
    if (s.hunter) { // walks whether or not it is watched, in heavy lurches
      if (s.stun || s.wait) continue; if (d > 48) { placeFar(s, 28, 36); continue; } s.step += dt * 1.9; const ph = s.step % 1, sp = (3.05 + W.lit * .14) * (d > 22 ? 1.4 : 1) * 1.57 * Math.sin(ph * Math.PI); walk(s, dx, dz, d, sp * dt); s.g.rotation.z = Math.sin(s.step * Math.PI) * .07; s.g.position.y += Math.abs(Math.sin(ph * Math.PI)) * .07; if (ph < dt * 1.9) { sfx.thud(panOf(s)); if (d < 9) W.shake = Math.max(W.shake, .3 * (1 - d / 9)); } s.pose(d < 7 ? 'lunge' : 'reach'); if (d < 1.25) return die(s); continue;
    }
    if (seen || s.stun || s.wait) continue; if (d > 46) { placeFar(s, 26, 36); continue; }
    if (++hunting > 3 + W.lit && d > 12) continue; // the rest hang back
    const sp = dark && vis ? 4.4 : (2.1 + W.lit * .27) * (d > 18 ? 1.7 : 1); walk(s, dx, dz, d, sp * dt); s.moved += sp * dt; s.pose(d < 5 ? 'lunge' : d < 13 ? 'reach' : 'weep'); noisy.push([d, s]); if (d < 1.12 && W.t > 6) return die(s);
  }
  W.fear = mix(W.fear, clamp(1 - (nearest - 2) / 11, 0, 1), Math.min(1, dt * 3)); noisy.sort((a, b) => a[0] - b[0]);
  if (A) S.scrapes.forEach((c, i) => { const n = noisy[i], t = A.currentTime; c.m.gain.setTargetAtTime(n ? clamp(1.1 - n[0] / 21, 0, 1) ** 2 * (.45 + .55 * noise(W.t * 9, i * 7)) * .75 : 0, t, .04); if (n) { c.p.pan.setTargetAtTime(panOf(n[1]), t, .05); c.b.frequency.value = 170 + 190 * noise(W.t * 5, i); } });
}
const panOf = s => { const a = Math.atan2(s.x - P.x, s.z - P.z); return clamp(-Math.sin(a - P.yaw) * -.95 * 1, -1, 1); };
function walk(s, dx, dz, d, len) { const a = Math.atan2(dx, dz) + (d > 4 ? Math.sin(W.t * .7 + s.phase) * .3 + s.bias * .4 : 0); len = Math.min(len, Math.max(0, d - .8)); const ox = s.x, oz = s.z; s.x += Math.sin(a) * len; s.z += Math.cos(a) * len; pushOut(s, .36, s); if (Math.hypot(s.x - ox, s.z - oz) < len * .4) { const q = s.bias > 0 ? 1 : -1; s.x += Math.cos(a) * len * q; s.z -= Math.sin(a) * len * q; pushOut(s, .36, s); } s.g.rotation.y = Math.atan2(P.x - s.x, P.z - s.z); s.sync(); }
function shrineLogic(dt) {
  let close = null; for (const s of active()) if (!s.lit && Math.hypot(s.x - P.x, s.z - P.z) < 2.4) close = s; $('use').hidden = !close; if (close) { const on = keys.KeyE || using; close.p = clamp(close.p + (on ? dt / 2.6 : -dt / 2), 0, 1); $('prog').style.transform = `scaleX(${close.p})`; if (on && Math.random() < dt * 5) hit({ n: 1, nf: 2600, t: .05, v: .2, q: 2 }); if (close.p >= 1) lightCandle(close); }
  if (W.lit === NEED) { gate.open = Math.min(1, gate.open + dt * .35); gate.leaves.forEach(([l, s]) => l.rotation.y = -s * gate.open * 1.7); gate.light.material.opacity = gate.open * .8; if (Math.hypot(P.x - GATE.x, P.z - GATE.z) < 1.4) win(); }
}
const comp = $('compass'), marks = [['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([t, a]) => { const e = document.createElement('span'); e.textContent = t; comp.append(e); return [e, a * Math.PI / 180]; }), pips = Array.from({ length: NEED }, () => { const e = document.createElement('i'); comp.append(e); return e; }), gatePip = document.createElement('i'); gatePip.className = 'gate'; comp.append(gatePip);
function hud(dt) {
  const w = comp.clientWidth, set = (e, b, o = 1) => { let r = b + P.yaw; r = Math.atan2(Math.sin(r), Math.cos(r)); e.style.transform = `translateX(${r / 1.5 * w / 2}px)`; e.style.opacity = Math.abs(r) < 1.5 ? o : 0; }; marks.forEach(([e, a]) => set(e, a, .8)); active().forEach((s, i) => { const d = Math.hypot(s.x - P.x, s.z - P.z); set(pips[i], Math.atan2(s.x - P.x, -(s.z - P.z)), s.lit ? 0 : clamp(1.25 - d / 90, .25, 1)); }); set(gatePip, Math.atan2(GATE.x - P.x, -(GATE.z - P.z)), W.lit === NEED ? 1 : 0);
  $('breath').style.transform = `scaleX(${P.breath})`; $('breath').style.background = P.tired ? '#d9492e' : ''; $('flare').style.transform = `scaleX(${W.flare})`; $('flareText').textContent = W.flare >= 1 ? 'Flare ready' : 'Flare charging'; if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0; $('fear').style.opacity = W.fear * .75;
}
function ambient(dt, t) {
  sky.position.copy(cam.position); dust.position.copy(cam.position); dust.rotation.y = t * .02; if (!calm) $('grain').style.transform = `translate(${Math.random() * 100 | 0}px,${Math.random() * 100 | 0}px)`;
  for (const m of mist) { m.position.x += m.userData.v * dt; const wrap = (v, c) => c + ((v - c + 32) % 64 + 64) % 64 - 32; m.position.x = wrap(m.position.x, cam.position.x); m.position.z = wrap(m.position.z, cam.position.z); m.position.y = height(m.position.x, m.position.z) + .8; m.material.opacity = .13 * clamp((Math.hypot(m.position.x - cam.position.x, m.position.z - cam.position.z) - 5) / 9, 0, 1); }
  for (const c of chunks) { const b = c.boundingSphere; c.visible = b.center.distanceTo(cam.position) - b.radius < 58; }
  const l = shrines.filter(s => s.on).sort((a, b) => Math.hypot(a.x - cam.position.x, a.z - cam.position.z) - Math.hypot(b.x - cam.position.x, b.z - cam.position.z)); for (const s of l) { const k = .8 + .3 * noise(t * 6, s.x), d = Math.hypot(s.x - cam.position.x, s.z - cam.position.z), f = clamp(1.25 - d / 62, 0, 1); s.wisp.material.opacity = k * f; s.halo.material.opacity = .28 * k * f; }
  lamps.forEach((p, i) => { const s = l[i]; if (!s) { p.intensity = 0; return; } p.position.set(s.x, s.y + 1.56, s.z); p.color.set(s.lit ? '#ff9a3c' : '#6fb6dc'); p.intensity = (s.lit ? 9 : 3) * (.8 + .3 * noise(t * 7, i * 9)); });
}
const TORCH = 42; let last = 0, slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; tick(Math.min(.05, Math.max(0, raw)), now / 1000);
  if (state === 'play' && raw < .5) { slow += raw; if (++frames === 90) { const a = slow / 90; if (a > .027 && pr > .6) { pr = Math.max(.6, pr * .82); gl.setPixelRatio(pr); size(); } slow = frames = 0; } }
}
function tick(dt, t) {
  if (state === 'load') return; if (state === 'pause' || state === 'over') { ambient(0, t); gl.render(scene, cam); return; }
  if (state === 'title') { const s = statues[0]; cam.position.set(START.x + (calm ? 0 : Math.sin(t * .22) * .12), height(START.x, START.z) + 1.58, START.z); const wide = cam.aspect > 1; cam.rotation.set(.0, wide ? .3 : 0, 0); if (!wide) cam.rotation.x = -.1; cam.updateMatrixWorld(); const f = noise(t * 3, 1) > .8 && noise(t * 23, 4) > .5 ? .25 : 1; torchFollow(0, 13 * f); torch.target.position.set(s.x, s.g.position.y + 1.4, s.z); torch.target.updateMatrixWorld(); ambient(dt, t); gl.render(scene, cam); return; }
  if (state === 'play') {
    W.t += dt; W.sting -= dt; W.shake = Math.max(0, W.shake - dt * 1.6); W.flare = Math.min(1, W.flare + dt / 16); W.burst = Math.max(0, W.burst - dt * 1.7);
    movePlayer(dt); camera(dt); W.nextFlick -= dt; if (W.nextFlick <= 0) { W.flick = R(.35, .65); W.nextFlick = R(11, 20) - W.lit * 1.3; sfx.click(); } W.flick = Math.max(0, W.flick - dt);
    moveStatues(dt); if (state === 'play') { shrineLogic(dt); hud(dt); }
    const fl = W.flick > 0 ? 0 : W.nextFlick < 1 && noise(t * 26, 3) > .55 ? .35 : 1; torchFollow(dt, TORCH * fl * (1 + W.burst * W.burst * (calm ? 2 : 9))); hemi.intensity = W.flick > 0 ? .2 : .85;
    if ((W.beat -= dt) <= 0) { if (W.fear > .15) sfx.beat(.25 + W.fear * .6); W.beat = mix(1.15, .48, W.fear); } if ((W.twig -= dt) <= 0) { sfx.twig(); W.twig = R(7, 20); } if (A && state === 'play') S.drone.gain.setTargetAtTime(.025 + W.fear * .1 + W.lit * .008, A.currentTime, .4);
  } else if (state === 'dying') {
    W.end += dt; const s = W.killer, k = Math.min(1, W.end * 9), a = Math.atan2(s.x - P.x, s.z - P.z), dist = mix(1.1, .36, Math.min(1, W.end * 1.6)) * s.h; P.yaw += Math.atan2(Math.sin(a + Math.PI - P.yaw), Math.cos(a + Math.PI - P.yaw)) * k; P.pitch = mix(P.pitch, .0, k); W.shake = calm ? 0 : 1.1 * (1 - W.end * .5); camera(dt);
    const hy = HEAD.y * s.h, fz = .2 * s.h; s.g.rotation.set(0, a + Math.PI, 0); s.g.position.set(P.x + Math.sin(a) * (dist + fz), cam.position.y - hy + .02, P.z + Math.cos(a) * (dist + fz)); hemi.intensity = .5; s.m.castShadow = false; torchFollow(0, 9 * (calm || noise(t * 30, 1) > .28 ? 1 : .15)); torch.position.copy(cam.position); torch.position.y += .16; torch.position.x += Math.cos(P.yaw) * .14; torch.position.z -= Math.sin(P.yaw) * .14; torch.target.position.set(s.g.position.x, cam.position.y - .03, s.g.position.z); torch.target.updateMatrixWorld(); $('fear').style.opacity = .35; if (W.end > 1.25) $('black').style.opacity = 1; if (W.end > 2) finish();
  }
  ambient(dt, t); gl.render(scene, cam);
}
setTimeout(() => {
  buildShrines(); buildGate(); buildWorld(); buildMist(); buildStatues(); shrines.forEach(s => { s.on = false; s.g.visible = false; });
  P.x = START.x; P.z = START.z; const wide = cam.aspect > 1; statues.forEach((s, i) => { s.g.visible = i < 3; }); const [a, b, c] = statues;
  a.at(START.x - (wide ? .05 : 0), START.z - (wide ? 2.3 : 3)); a.pose('reach'); a.g.rotation.y = wide ? .05 : 0; b.at(START.x - 3.2, START.z - 8.5); b.g.rotation.y = .3; c.at(START.x + 1.6, START.z - 7); c.g.rotation.y = -.2;
  state = 'title'; $('start').disabled = false; $('start').textContent = 'Enter the wood'; if (location.hash === '#test') window.game = { P, W, statues, shrines, keys, gate, GATE, begin, tick, die, flare, inView, lightCandle, panOf, gl, geos, state: () => state };
  requestAnimationFrame(frame);
}, 60);
}
