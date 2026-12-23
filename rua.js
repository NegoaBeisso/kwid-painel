// rua.js - as ruas de verdade em volta do carro (OpenStreetMap, pelo OpenFreeMap, gratis e sem cadastro).
// Baixa cada pedaco do mapa (uns 2 km) uma vez e guarda no tablet. O carro fica no centro e a cidade gira em volta.
import * as T from './three.min.js?v=954c1c22';
const K = .5, RAIO = 170, Z = 14, N2 = 2 ** Z, VOLTA = 40075016.686;      // K: unidades por metro; RAIO em unidades (340 m)
const LARG = [6.6, 6, 5.4, 4.7, 2.7], PI = Math.PI, norm = a => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI };
const CLASSE = { motorway: 0, trunk: 0, primary: 1, secondary: 1, tertiary: 2, minor: 3, service: 4 };
const tileDe = (lat, lon) => [(lon + 180) / 360 * N2, (1 - Math.asinh(Math.tan(lat * PI / 180)) / PI) / 2 * N2];

// ------------------------------------------------------------ leitura do pedaco do mapa (formato MVT)
// Le aos poucos (5 ms por vez) para o carro continuar andando liso enquanto isso.
const pausa = () => new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok() }; c.port2.postMessage(0) });
async function leTile(buf) {
  const b = new Uint8Array(buf), td = new TextDecoder(), dv = new DataView(buf); let p = 0;
  const vi = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128 } while (c > 127); return r };
  const campos = (fim, f) => { while (p < fim) { const k = vi(), w = k & 7, n = k >> 3; if (w === 0) f(n, vi(), 0); else if (w === 2) { const t = vi(), e = p + t; f(n, p, e); p = e } else { f(n, p, -w); p += w === 5 ? 4 : 8 } } };
  const out = { r: [], n: [], e: [], v: [] };
  const quero = { transportation: 1, transportation_name: 1, building: 1, landcover: 1, park: 1, water: 1 };
  const camadas = []; campos(b.length, (n0, a, fimL) => camadas.push([a, fimL]));
  let lim = performance.now() + 5; const folga = async () => { if (performance.now() > lim) { await pausa(); lim = performance.now() + 5 } };
  for (const [a, fimL] of camadas) {
    let nome = '', ks = [], vs = [], fs = [], ext = 4096, vl = []; p = a;
    campos(fimL, (n, x, e) => { if (n === 1) nome = td.decode(b.subarray(x, e)); else if (n === 2) fs.push([x, e]); else if (n === 3) ks.push([x, e]); else if (n === 5) ext = x; else if (n === 4) vl.push([x, e]) });
    if (!quero[nome]) continue;
    ks = ks.map(([x, e]) => td.decode(b.subarray(x, e)));
    for (const [x, e] of vl) { p = x; campos(e, (m, y, g) => { vs.push(m === 1 ? td.decode(b.subarray(y, g)) : m === 2 ? dv.getFloat32(y, true) : m === 3 ? dv.getFloat64(y, true) : m === 6 ? (y % 2 ? -(y + 1) / 2 : y / 2) : m === 4 && y > 2 ** 53 ? y - 2 ** 64 : y) }) }
    const s = 4096 / ext;
    for (const [x, e] of fs) {
      await folga();
      const tg = {}; let tipo = 0, geo = null; p = x;
      campos(e, (n, y, g) => { if (n === 3) tipo = y; else if (n === 4) geo = [y, g]; else if (n === 2) { while (p < g) { const c = vi(), d = vi(); tg[ks[c]] = vs[d] } } });
      if (!geo) continue;
      if (nome === 'transportation' && !(tg.class in CLASSE)) continue;
      const linhas = []; let cx = 0, cy = 0, l = null; p = geo[0];
      while (p < geo[1]) { const c = vi(), q = c & 7, k = c >> 3; if (q === 7) continue;
        for (let i = 0; i < k; i++) { const u = vi(), w = vi(); cx += (u % 2 ? -(u + 1) / 2 : u / 2); cy += (w % 2 ? -(w + 1) / 2 : w / 2); if (q === 1) { l = []; linhas.push(l) } l.push(cx * s, cy * s) } }
      p = e;
      if (nome === 'transportation') { for (const g of linhas) for (const c of recorta(g)) out.r.push({ c: tg.ramp ? Math.max(2, CLASSE[tg.class]) : CLASSE[tg.class], rampa: !!tg.ramp, o: tg.oneway === 1 ? 1 : tg.oneway === -1 ? -1 : 0, z: tg.brunnel === 'tunnel' ? -1 : tg.brunnel === 'bridge' ? (tg.layer || 1) : 0, p: c }) }
      else if (nome === 'transportation_name') { if (tg.name && (tg.class in CLASSE) && tipo === 2) for (const g of linhas) out.n.push({ nome: tg['name:latin'] || tg.name, p: g }) }
      else if (tipo === 3) { const o = nome === 'building' ? (tg.hide_3d ? null : out.e) : nome === 'water' || nome === 'park' || tg.class === 'grass' || tg.class === 'wood' ? out.v : null; if (!o) continue;
        for (const g of poligonos(linhas)) { const c = g[0]; let mx = 0, my = 0; for (let i = 0; i < c.length; i += 2) { mx += c[i]; my += c[i + 1] } mx /= c.length / 2; my /= c.length / 2; if (nome === 'building' && (mx < 0 || my < 0 || mx >= 4096 || my >= 4096)) continue; o.push(nome === 'building' ? { h: tg.render_height || 5, a: g, m: [mx, my] } : { t: nome === 'water' ? 1 : 0, a: g }) } }
    }
  }
  return out;
}
function recorta(g) { // corta a linha na borda do pedaco, para nao repetir a mesma rua nos vizinhos
  const out = []; let at = null;
  for (let i = 0; i + 3 < g.length; i += 2) { const x0 = g[i], y0 = g[i + 1], dx = g[i + 2] - x0, dy = g[i + 3] - y0; let a = 0, b = 1, ok = true;
    for (const [q, r] of [[-dx, x0], [dx, 4096 - x0], [-dy, y0], [dy, 4096 - y0]]) { if (q === 0) { if (r < 0) ok = false } else { const t = r / q; if (q < 0) a = Math.max(a, t); else b = Math.min(b, t) } }
    if (!ok || a >= b) { at = null; continue }
    if (!at || a > 0) { at = [x0 + dx * a, y0 + dy * a]; out.push(at) } at.push(x0 + dx * b, y0 + dy * b); if (b < 1) at = null }
  return out }
function poligonos(l) { const area = g => { let s = 0; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) s += g[j] * g[i + 1] - g[i] * g[j + 1]; return s }, o = [];
  for (const g of l) { if (g.length < 6) continue; if (area(g) > 0) o.push([g]); else if (o.length) o[o.length - 1].push(g) } return o }

// ------------------------------------------------------------ guarda os pedacos no tablet
let bd; const db = () => bd || (bd = new Promise((ok, no) => { const q = indexedDB.open('kwid_ruas', 1); q.onupgradeneeded = () => q.result.createObjectStore('tiles'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) }));
const le = async k => { try { const b = await db(); return await new Promise(ok => { const q = b.transaction('tiles').objectStore('tiles').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null) }) } catch (e) { return null } };
const poe = async (k, v) => { try { const b = await db(); b.transaction('tiles', 'readwrite').objectStore('tiles').put(v, k) } catch (e) {} };
let modelo = null;
async function baixa(x, y) {
  const k = x + '/' + y, g = await le(k); if (g && Date.now() - g.t < 120 * 864e5) return leTile(g.b);
  try {
    if (!modelo) { const r = await fetch('https://tiles.openfreemap.org/planet', { referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('mapa ' + r.status); modelo = (await r.json()).tiles[0] }
    const r = await fetch(modelo.replace('{z}', Z).replace('{x}', x).replace('{y}', y), { referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error('mapa ' + r.status);
    const b = await r.arrayBuffer(), d = await leTile(b); poe(k, { t: Date.now(), b }); return d;
  } catch (e) { if (g) return leTile(g.b); throw e }
}

// ------------------------------------------------------------ cores e materiais do chao
const COR = {
  noite: { chao: 0x0e1822, borda: [0x5a7086, 0x506478, 0x47596b, 0x3b4b5b, 0x26323e], rua: [0x33434f, 0x2f3d49, 0x2a3743, 0x25313c, 0x1b252e], marca: [0xe9c34a, 0xb9c8d6, 0x8fa6ba], area: [0x15382a, 0x123350], pred: [0x6b859d, 0x22344a] },
  dia: { chao: 0xd3dbe2, borda: [0x8798a8, 0x94a4b3, 0xa0aebb, 0xadb9c4, 0xc0cad3], rua: [0x66737f, 0x6c7985, 0x74818d, 0x7d8994, 0x98a3ad], marca: [0xffd84d, 0xf4f8fb, 0xe3ebf1], area: [0xb9d3b4, 0xa8cbe2], pred: [0xffffff, 0xc3ced9] }
};
const NEVOA = 'float nevoa(vec2 w){return 1.-smoothstep(46.,112.,length(w-vec2(16.,0.)));}';
function chapado(ordem) {
  const m = new T.ShaderMaterial({ uniforms: { P: { value: Array.from({ length: 5 }, () => new T.Color()) }, o: { value: 1 } }, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'attribute float t;varying vec2 w;varying float k;void main(){k=t;vec4 q=modelMatrix*vec4(position,1.);w=q.xz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: 'uniform vec3 P[5];uniform float o;varying vec2 w;varying float k;' + NEVOA + 'void main(){gl_FragColor=vec4(P[int(k+.5)],o*nevoa(w));}' });
  const x = new T.Mesh(new T.BufferGeometry(), m); x.renderOrder = ordem; x.frustumCulled = false; return x }
const poeGeo = (m, p, t, extra) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('t', new T.BufferAttribute(new Float32Array(t), 1)); if (extra) g.setAttribute('normal', new T.BufferAttribute(new Float32Array(extra), 3)); m.geometry.dispose(); m.geometry = g };

export function criaRua(cena, avisa) {
  const mundo = new T.Group(), reta = new T.Group(); cena.add(mundo, reta);
  const chao = chapado(-30), area = chapado(-29), borda = chapado(-28), rua = chapado(-27), marca = chapado(-26), seta = chapado(-25);
  const pred = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({ uniforms: { A: { value: new T.Color() }, B: { value: new T.Color() }, s: { value: 1 }, cam: { value: new T.Vector3() } }, transparent: true,
    vertexShader: 'attribute float t;varying vec3 q;varying vec3 n;varying float k;void main(){k=t;vec4 a=modelMatrix*vec4(position,1.);q=a.xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*a;}',
    fragmentShader: 'uniform vec3 A,B,cam;uniform float s;varying vec3 q;varying vec3 n;varying float k;' + NEVOA + 'void main(){float l=.62+.2*n.x+.14*n.z+.32*max(n.y,0.);vec3 c=mix(B,A,clamp(k*.55+max(n.y,0.)*.55,0.,1.))*mix(1.,clamp(l,.45,1.06),s);float a=nevoa(q.xz)*smoothstep(7.,17.,distance(cam,q))*smoothstep(2.6,5.,length(q.xz*vec2(.7,1.)));if(a<.02)discard;gl_FragColor=vec4(c,a*.94);}' }));
  pred.frustumCulled = false; pred.renderOrder = -10; mundo.add(area, borda, rua, marca, seta, pred); cena.add(chao); mundo.visible = false;
  { const p = [], t = []; for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * PI, b = (i + 1) / 48 * 2 * PI; p.push(16, -.01, 0, 16 + 130 * Math.cos(a), -.01, 130 * Math.sin(a), 16 + 130 * Math.cos(b), -.01, 130 * Math.sin(b)); t.push(0, 0, 0) } poeGeo(chao, p, t) }
  // rua reta de reserva, para quando ainda nao ha GPS
  const rB = chapado(-28), rR = chapado(-27), rM = chapado(-26); reta.add(rB, rR, rM);
  { const fx = (p, x0, x1, l, z = 0) => p.push(x0, 0, z - l, x1, 0, z - l, x1, 0, z + l, x0, 0, z - l, x1, 0, z + l, x0, 0, z + l), a = [], b = [], c = []; fx(a, -130, 150, 2.65); fx(b, -130, 150, 2.35); for (let x = -132; x < 150; x += 6) fx(c, x, x + 3, .07); poeGeo(rB, a, Array(6).fill(3)); poeGeo(rR, b, Array(6).fill(3)); poeGeo(rM, c, Array(c.length / 3).fill(0)) }

  // ---- estado
  let O = null, mpt = 1, G = null, centro = null, fila = false, obra = null, tFix = 0, tema = '', ultErro = 0, status = 'gps';
  const tiles = new Map(), pos = { x: 0, z: 0, a: 0, lat: 0, ok: false }; let alvo = null, solto = null, gps = null, vGps = 0, prox = null, tProx = 0, sim = null, andou = 0, salvo = 0, taxa = 0, nomeAt = '';
  const paraXZ = (lat, lon) => { const [x, y] = tileDe(lat, lon); return [(x - O[0]) * mpt * K, (y - O[1]) * mpt * K] };

  async function garante(x, z) { // pede os pedacos do mapa que faltam em volta
    const cx = O[0] + x / K / mpt, cy = O[1] + z / K / mpt, d = (RAIO + 60) / K / mpt;
    for (let i = Math.floor(cx - d); i <= Math.floor(cx + d); i++) for (let j = Math.floor(cy - d); j <= Math.floor(cy + d); j++) { const k = i + '/' + j; if (tiles.has(k)) continue;
      tiles.set(k, null); baixa(i, j).then(t => { tiles.set(k, { ...t, i, j }); fila = true }).catch(() => { ultErro = performance.now(); status = 'internet'; setTimeout(() => tiles.get(k) === null && tiles.delete(k), 15000) }) }
    if (tiles.size > 24) for (const [k, t] of tiles) if (t && (Math.abs(t.i + .5 - cx) > 2 || Math.abs(t.j + .5 - cy) > 2)) tiles.delete(k) }

  // ---- monta ruas, cruzamentos e predios em volta do ponto
  function* constroi(x0, z0) {
    const S = 4096, un = mpt * K, rs = [], nm = [], R2 = RAIO + 6;
    const conv = (t, p) => { const o = new Array(p.length); for (let i = 0; i < p.length; i += 2) { o[i] = (t.i + p[i] / S - O[0]) * un; o[i + 1] = (t.j + p[i + 1] / S - O[1]) * un } return o };
    const perto = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]) } return a < x0 + R2 && c > x0 - R2 && b < z0 + R2 && d > z0 - R2 };
    const eP = [], eT = [], eN = [], aP = [], aT = []; let nq = 0; yield;
    for (const t of tiles.values()) { if (!t) continue;
      for (const r of t.r) { const p = conv(t, r.p); if (perto(p)) rs.push({ ...r, p }) }
      for (const n of t.n) { const p = conv(t, n.p); if (perto(p)) nm.push({ nome: n.nome, p }) }
      for (const [lista, ed] of [[t.v, 0], [t.e, 1]]) for (const f of lista) { if (ed) { if (!(++nq % 300)) yield; if (Math.abs((t.i + f.m[0] / S - O[0]) * un - x0) > R2 + 50 || Math.abs((t.j + f.m[1] / S - O[1]) * un - z0) > R2 + 50) continue } const c = conv(t, f.a[0]); if (!perto(c)) continue; yield; const an = f.a.map((g, i) => i ? conv(t, g) : c);
        if (!f.tri) { const v2 = g => { const o = []; for (let i = 0; i < g.length; i += 2) o.push(new T.Vector2(g[i], g[i + 1])); if (o.length > 3 && o[0].equals(o[o.length - 1])) o.pop(); return o }; const cs = f.a.map(v2); try { f.tri = T.ShapeUtils.triangulateShape(cs[0], cs.slice(1)).flat() } catch (e) { f.tri = [] } f.vs = cs.map(c => c.length) }
        const vs = []; an.forEach((g, i) => { for (let j = 0; j < f.vs[i]; j++) vs.push([g[2 * j], g[2 * j + 1]]) });
        if (!ed) { for (const i of f.tri) { aP.push(vs[i][0], 0, vs[i][1]); aT.push(f.t) } continue }
        const h = .5 + Math.min(45, f.h) * .075; for (const i of f.tri) { eP.push(vs[i][0], h, vs[i][1]); eT.push(1); eN.push(0, 1, 0) }
        an.forEach((g, i) => { const n = f.vs[i]; for (let j = 0; j < n; j++) { const a = [g[2 * j], g[2 * j + 1]], q = (j + 1) % n, b = [g[2 * q], g[2 * q + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l; eP.push(a[0], 0, a[1], a[0], h, a[1], b[0], h, b[1], a[0], 0, a[1], b[0], h, b[1], b[0], 0, b[1]); eT.push(0, 1, 1, 0, 1, 0); for (let u = 0; u < 6; u++) eN.push(nx, 0, nz) } }) } }
    // cruzamentos: onde duas ruas do mesmo nivel se encontram
    const gr = new Map(), sg = []; rs.forEach((r, i) => { r.k = []; for (let j = 0; j + 3 < r.p.length; j += 2) { r.k.push([0, 1]); const s = { r, j: j / 2, a: r.p[j], b: r.p[j + 1], c: r.p[j + 2], d: r.p[j + 3] }; const n = sg.push(s) - 1;
      for (let u = Math.floor((Math.min(s.a, s.c) - 1) / 24); u <= Math.floor((Math.max(s.a, s.c) + 1) / 24); u++) for (let v = Math.floor((Math.min(s.b, s.d) - 1) / 24); v <= Math.floor((Math.max(s.b, s.d) + 1) / 24); v++) { const q = u + ',' + v; (gr.get(q) || gr.set(q, []).get(q)).push(n) } } });
    const visto = new Set(); yield;
    for (const l of gr.values()) { yield; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const A = sg[l[i]], B = sg[l[j]]; if (A.r === B.r && Math.abs(A.j - B.j) < 2) continue; if (A.r.z !== B.r.z) continue; const ch = Math.min(l[i], l[j]) * 1e5 + Math.max(l[i], l[j]); if (visto.has(ch)) continue; visto.add(ch);
      const ux = A.c - A.a, uz = A.d - A.b, vx = B.c - B.a, vz = B.d - B.b, det = ux * vz - uz * vx, la = Math.hypot(ux, uz), lb = Math.hypot(vx, vz); if (!la || !lb || Math.abs(det) < .08 * la * lb) continue;
      const wx = B.a - A.a, wz = B.b - A.b, t = (wx * vz - wz * vx) / det, u = (wx * uz - wz * ux) / det, ea = .7 / la, eb = .7 / lb; if (t < -ea || t > 1 + ea || u < -eb || u > 1 + eb) continue; A.r.k[A.j].push(Math.max(0, Math.min(1, t))); B.r.k[B.j].push(Math.max(0, Math.min(1, u))) } }
    const nos = [], hn = new Map(), ed = []; const no = (x, z) => { const a = Math.round(x), b = Math.round(z); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const n of hn.get((a + i) + ',' + (b + j)) || []) if (Math.hypot(nos[n].x - x, nos[n].z - z) < .8) return n; const n = nos.push({ x, z, e: [], l: 0, c: 4 }) - 1, q = a + ',' + b; (hn.get(q) || hn.set(q, []).get(q)).push(n); return n };
    for (const r of rs) { yield; r.ed = []; let ant = -1; r.k.forEach((ks, j) => { ks.sort((a, b) => a - b); const [x, z, X, Q] = r.p.slice(2 * j, 2 * j + 4); for (const t of ks) { const n = no(x + (X - x) * t, z + (Q - z) * t); if (ant >= 0 && n !== ant) { const A = nos[ant], B = nos[n], e = { a: ant, b: n, r, o: r.o, len: Math.hypot(B.x - A.x, B.z - A.z), ang: Math.atan2(B.z - A.z, B.x - A.x) }; const i = ed.push(e) - 1; A.e.push(i); B.e.push(i); r.ed.push(e) } ant = n } }) }
    for (const e of ed) for (const n of [e.a, e.b]) { const w = (e.r.rampa ? 3.9 : LARG[e.r.c]) / 2; if (w > nos[n].l) { nos[n].l = w; nos[n].c = e.r.c } }
    for (const n of nos) n.x3 = n.e.filter(i => ed[i].r.c < 4).length >= 3;
    // desenho: borda, asfalto e faixas
    yield; const bP = [], bT = [], rP = [], rT = [], mP = [], mT = [];
    const faixa = (P, Tt, e, l, t) => { const A = nos[e.a], B = nos[e.b], nx = -Math.sin(e.ang) * l, nz = Math.cos(e.ang) * l; P.push(A.x + nx, 0, A.z + nz, B.x + nx, 0, B.z + nz, B.x - nx, 0, B.z - nz, A.x + nx, 0, A.z + nz, B.x - nx, 0, B.z - nz, A.x - nx, 0, A.z - nz); for (let i = 0; i < 6; i++) Tt.push(t) };
    const disco = (P, Tt, n, l, t) => { for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI, b = (i + 1) / 10 * 2 * PI; P.push(n.x, 0, n.z, n.x + l * Math.cos(a), 0, n.z + l * Math.sin(a), n.x + l * Math.cos(b), 0, n.z + l * Math.sin(b)); Tt.push(t, t, t) } };
    const ord = ed.slice().sort((a, b) => a.r.z - b.r.z || b.r.c - a.r.c); for (const e of ord) { const l = (e.r.rampa ? 3.9 : LARG[e.r.c]) / 2; faixa(bP, bT, e, l + .3, e.r.c); faixa(rP, rT, e, l, e.r.c) }
    yield; for (const n of nos.slice().sort((a, b) => b.c - a.c)) { disco(bP, bT, n, n.l + .3, n.c); disco(rP, rT, n, n.l, n.c) }
    const quad = (x, z, a, c, l, t, off = 0) => { const dx = Math.cos(a), dz = Math.sin(a), ox = x - dz * off, oz = z + dx * off, nx = -dz * l, nz = dx * l; mP.push(ox + nx, 0, oz + nz, ox + dx * c + nx, 0, oz + dz * c + nz, ox + dx * c - nx, 0, oz + dz * c - nz, ox + nx, 0, oz + nz, ox + dx * c - nx, 0, oz + dz * c - nz, ox - nx, 0, oz - nz); for (let i = 0; i < 6; i++) mT.push(t) };
    for (const r of rs) { if (r.c > 3) continue; yield; let fase = 0, pro = 9; for (const e of r.ed) { const A = nos[e.a], B = nos[e.b], g0 = A.x3 ? A.l + 1.6 : 0, g1 = e.len - (B.x3 ? B.l + 1.6 : 0), cx = Math.cos(e.ang), cz = Math.sin(e.ang);
      let s = -fase; for (; s < e.len; s += 5) { const i = Math.max(s, g0), f = Math.min(s + 2.4, g1); if (f - i > .3) { if (!r.o) quad(A.x + cx * i, A.z + cz * i, e.ang, f - i, .07, 0); else if (r.c < 3 && !r.rampa) for (const o of [-1, 1]) quad(A.x + cx * i, A.z + cz * i, e.ang, f - i, .055, 1, o * LARG[r.c] / 6) } } fase = e.len - (s - 5);
      if (r.o) { let q = pro; for (; q < e.len; q += 22) if (q > g0 + 1.5 && q < g1 - 1.5) { const x = A.x + cx * q, z = A.z + cz * q, d = r.o < 0 ? PI : 0; for (const k of [2.5, -2.5]) quad(x, z, e.ang + d + k, 1.05, .11, 2) } pro = q - e.len } } }
    yield; poeGeo(borda, bP, bT); poeGeo(rua, rP, rT); poeGeo(marca, mP, mT); poeGeo(area, aP, aT); yield; poeGeo(pred, eP, eT, eN);
    G = { nos, ed, nm }; prox = null; tProx = 0; mundo.visible = ed.length > 0; reta.visible = !mundo.visible; status = ed.length ? 'ok' : 'vazio';
    if (alvo) { const c = casa(alvo.x, alvo.z, alvo.a, 1); alvo = c || alvo; if (!c) alvo.e = -1 } if (sim) sim.c = null;
  }

  // ---- encaixa um ponto do GPS na rua certa
  function casa(x, z, a, peso) { if (!G) return null; let m = null, mc = 26;
    G.ed.forEach((e, i) => { const A = G.nos[e.a], cx = Math.cos(e.ang), cz = Math.sin(e.ang), dx = x - A.x, dz = z - A.z, s = Math.max(0, Math.min(e.len, dx * cx + dz * cz)), d = Math.hypot(dx - cx * s, dz - cz * s); if (d > 17) return;
      for (const g of [1, -1]) { let c = d + (e.r.c === 4 ? 3.5 : 0) + (e.r.z < 0 ? 4 : 0) + (e.o && e.o !== g ? 9 : 0) + (alvo && alvo.r === e.r && alvo.g === g ? -1.5 : 0); if (a != null) c += Math.abs(norm(e.ang + (g < 0 ? PI : 0) - a)) / PI * 26 * peso; else if (g < 0) c += .1; if (c < mc) { mc = c; m = { e: i, g, s: g > 0 ? s : e.len - s, r: e.r } } } });
    return m && posDe(m) }
  function posDe(c) { const e = G.ed[c.e], A = G.nos[c.g > 0 ? e.a : e.b]; c.a = norm(e.ang + (c.g < 0 ? PI : 0)); c.x = A.x + Math.cos(c.a) * c.s; c.z = A.z + Math.sin(c.a) * c.s; return c }
  function saidas(n, vem, a) { return G.nos[n].e.filter(i => i !== vem).map(i => { const e = G.ed[i], g = e.a === n ? 1 : -1, o = norm(e.ang + (g < 0 ? PI : 0)); return { e: i, g, a: o, rel: norm(o - a), pode: !e.o || e.o === g, c: e.r.c } }) }
  function avanca(c, d, escolhe) { // anda pela rua; na esquina segue reto (ou o que "escolhe" mandar) e espera o GPS para virar
    c.s += d; for (let k = 0; k < 12; k++) { const e = G.ed[c.e]; if (c.s <= e.len) break; const n = c.g > 0 ? e.b : e.a, l = saidas(n, c.e, c.a).filter(o => o.pode); const o = escolhe ? escolhe(l) : l.filter(o => Math.abs(o.rel) < .8).sort((p, q) => Math.abs(p.rel) - Math.abs(q.rel))[0]; if (!o) { if (escolhe) { c.s -= e.len; c.g = -c.g; c.a = norm(c.a + PI); continue } c.s = e.len; break } c.s -= e.len; c.e = o.e; c.g = o.g; c.r = G.ed[o.e].r; c.a = o.a } return posDe(c) }
  function nomeEm(x, z, a) { let m = '', md = 4.5; for (const n of G.nm) for (let i = 0; i + 3 < n.p.length; i += 2) { const dx = n.p[i + 2] - n.p[i], dz = n.p[i + 3] - n.p[i + 1], l = Math.hypot(dx, dz); if (!l) continue; const s = Math.max(0, Math.min(l, ((x - n.p[i]) * dx + (z - n.p[i + 1]) * dz) / l)), d = Math.hypot(x - n.p[i] - dx / l * s, z - n.p[i + 1] - dz / l * s); if (d < md && Math.abs(Math.sin(Math.atan2(dz, dx) - a)) < .45) { md = d; m = n.nome } } return m }
  function esquina() { // proxima esquina na frente: o que da para fazer em cada lado
    if (!alvo || alvo.e < 0) return null; let e = G.ed[alvo.e], g = alvo.g, d = e.len - alvo.s, a = alvo.a, i = alvo.e;
    for (let k = 0; k < 60 && d < 150; k++) { const n = g > 0 ? e.b : e.a, l = saidas(n, i, a).filter(o => Math.abs(o.rel) < 2.8 && (o.c < 4 || e.r.c === 4)); const lado = l.filter(o => Math.abs(o.rel) > .6);
      if (l.length > 1 && lado.length) { const q = f => { const o = l.filter(f).sort((p, q) => q.pode - p.pode || p.c - q.c)[0]; if (!o) return null; const N = G.nos[n]; return { pode: o.pode, nome: nomeEm(N.x + Math.cos(o.a) * 6, N.z + Math.sin(o.a) * 6, o.a), a: o.a } };
        return { n, no: G.nos[n], d, esq: q(o => o.rel < -.6), reto: q(o => Math.abs(o.rel) <= .6), dir: q(o => o.rel > .6) } }
      const o = l.sort((p, q) => Math.abs(p.rel) - Math.abs(q.rel))[0]; if (!o) return null; i = o.e; g = o.g; a = o.a; e = G.ed[i]; d += e.len }
    return null }
  function pintaSetas(p) { const P = [], t = []; if (p) for (const s of [p.esq, p.reto, p.dir]) if (s && s.pode) { const cx = Math.cos(s.a), cz = Math.sin(s.a), r = p.no.l + 1.2, at = (u, v) => P.push(p.no.x + cx * u - cz * v, 0, p.no.z + cz * u + cx * v); at(r, .22); at(r + 2.6, .22); at(r + 2.6, -.22); at(r, .22); at(r + 2.6, -.22); at(r, -.22); at(r + 2.4, .85); at(r + 4.2, 0); at(r + 2.4, -.85); for (let i = 0; i < 9; i++) t.push(0) } poeGeo(seta, P, t) }

  function posto(lat, lon, ang) { const [x, z] = paraXZ(lat, lon); pos.x = x; pos.z = z; if (ang != null) pos.a = ang; pos.ok = true }
  function origem(lat, lon) { O = tileDe(lat, lon); mpt = VOLTA / N2 * Math.cos(lat * PI / 180); G = null; alvo = null; centro = null; obra = null; tiles.clear(); mundo.visible = false; reta.visible = true }
  function fix(p) { // chegou posicao do GPS: {lat, lon, vel (m/s), rumo (graus), acc, t}
    if (p.acc > 80) return; tFix = performance.now(); if (!O) { origem(p.lat, p.lon) } let [x, z] = paraXZ(p.lat, p.lon); if (Math.hypot(x, z) > 8000) { origem(p.lat, p.lon); [x, z] = [0, 0]; pos.ok = false }
    const v = p.vel ?? 0; vGps = v; let a = p.rumo != null && !isNaN(p.rumo) && v > 1.2 ? p.rumo * PI / 180 - PI / 2 : null; if (a == null && gps && Math.hypot(x - gps.x, z - gps.z) > 4) a = Math.atan2(z - gps.z, x - gps.x);
    if (a != null || !gps) gps = { x, z, a: a ?? (gps ? gps.a : null) };
    if (!pos.ok) { posto(p.lat, p.lon, a ?? pos.a) } pos.lat = p.lat; pos.lon = p.lon;
    const parado = andou < .3 && alvo && alvo.e >= 0 && Math.hypot(alvo.x - x, alvo.z - z) < 9; if (parado) return;
    const c = casa(x, z, a ?? (gps ? gps.a : null), a != null ? 1 : .5); const idade = Math.min(2.5, Math.max(0, (Date.now() - (p.t || Date.now())) / 1000));
    if (c) { alvo = c; if (idade > 0) avanca(alvo, andou * K * idade); solto = null } else { solto = { x, z, a: a ?? pos.a }; alvo = null }
    const q = alvo || solto; if (Math.hypot(q.x - pos.x, q.z - pos.z) > 45) { pos.x = q.x; pos.z = q.z; pos.a = q.a }
    if (!sim && Date.now() - salvo > 8000) { salvo = Date.now(); try { localStorage.setItem('kwid_ult', JSON.stringify([p.lat, p.lon, pos.a])) } catch (e) {} } }
  let lat_ = 0, est = '';
  function anda(dt, vms, dia, cam) { // um quadro. Devolve se algo mudou.
    let mudou = false; andou = vms; const t = performance.now(), tm = dia ? 'dia' : 'noite';
    if (tm !== tema) { tema = tm; const c = COR[tm]; const po = (m, l) => l.forEach((x, i) => m.material.uniforms.P.value[i].set(x)); po(chao, [c.chao]); po(area, c.area); for (const m of [borda, rB]) po(m, c.borda); for (const m of [rua, rR]) po(m, c.rua); for (const m of [marca, rM]) po(m, c.marca); po(seta, [dia ? 0x06806b : 0x3fe0bd]); pred.material.uniforms.A.value.set(c.pred[0]); pred.material.uniforms.B.value.set(c.pred[1]); pred.material.uniforms.s.value = dia ? .42 : 1; mudou = true }
    if (sim) simula(dt);
    if (O && pos.ok) { garante(pos.x, pos.z); if ((fila || !centro || Math.hypot(pos.x - centro[0], pos.z - centro[1]) > 42) && [...tiles.values()].some(Boolean)) { if (!obra) { fila = false; centro = [pos.x, pos.z]; obra = constroi(pos.x, pos.z) } }
      if (obra) { const lim = performance.now() + (G ? 5 : 40); let f; do f = obra.next().done; while (!f && performance.now() < lim); if (f) { obra = null; mudou = true } if (f && !alvo && gps) { const c = casa(pos.x, pos.z, gps.a ?? pos.a, .6); if (c) { alvo = c; pos.a = gps.a == null ? c.a : pos.a } } } }
    if (!mundo.visible) { reta.position.x = ((reta.position.x - vms * K * 1.6 * dt) % 6); mudou = mudou || vms > .2 }
    else { let u = vms * K * dt; if (alvo && alvo.e >= 0) { const ax = alvo.x, az = alvo.z; avanca(alvo, u); u = Math.min(u, Math.hypot(alvo.x - ax, alvo.z - az)) } else if (solto) { solto.x += Math.cos(solto.a) * u; solto.z += Math.sin(solto.a) * u }
      const q = alvo || solto; if (q) { const f = 1 - Math.exp(-dt * 2.2), da = norm(q.a - pos.a), g = 1 - Math.exp(-dt * 2.8), px = pos.x, pz = pos.z; pos.x += Math.cos(q.a) * u; pos.z += Math.sin(q.a) * u; pos.x += (q.x - pos.x) * f; pos.z += (q.z - pos.z) * f; pos.a = norm(pos.a + da * g); taxa = da * g / Math.max(dt, .001);
        const lo = alvo && alvo.r && !alvo.r.o ? (alvo.r.c === 4 ? .5 : LARG[alvo.r.c] / 4) : 0; lat_ += (lo - lat_) * f; if (Math.abs(pos.x - px) + Math.abs(pos.z - pz) > .0015 || Math.abs(da) > .003) mudou = true }
      const c = Math.cos(pos.a), s = Math.sin(pos.a); mundo.rotation.y = pos.a; mundo.position.set(-(pos.x * c + pos.z * s), 0, -(-pos.x * s + pos.z * c) - lat_);
      if (t > tProx || (prox && alvo && prox.d < 2)) { tProx = t + 350; const p = esquina(), n0 = prox && prox.n; prox = p; if ((p && p.n) !== n0) { pintaSetas(p); mudou = true } if (alvo && alvo.e >= 0) nomeAt = nomeEm(alvo.x, alvo.z, alvo.a) || nomeAt; else nomeAt = '' } }
    pred.material.uniforms.cam.value.copy(cam.position);
    const e = mundo.visible ? (!sim && t - tFix > 20000 ? 'perdido' : 'ok') : !O ? 'gps' : status === 'internet' ? 'internet' : status === 'vazio' ? 'vazio' : 'carregando';
    avisa({ estado: e, rua: mundo.visible ? nomeAt : '', prox: prox && { m: prox.d / K, no: prox.no, esq: prox.esq, reto: prox.reto, dir: prox.dir } });
    return mudou }
  // ---- demonstracao: um motorista de mentira anda pelas ruas de verdade e gera pontos de GPS com erro
  function simula(dt) { if (!G) { if (!O) fix({ lat: sim.la, lon: sim.lo, vel: 0, t: Date.now() }); return }
    if (!sim.c) { const c = casa(sim.x ?? pos.x, sim.z ?? pos.z, sim.a, 1) || casa(pos.x, pos.z, null, 0); if (!c) return; sim.c = { ...c } }
    avanca(sim.c, andou * K * dt, l => { const v = l.filter(o => Math.abs(o.rel) < 2.6 && (o.c < 4)); if (!v.length) return l.sort((p, q) => Math.abs(p.rel) - Math.abs(q.rel))[0]; return Math.random() < .55 ? v.sort((p, q) => Math.abs(p.rel) - Math.abs(q.rel))[0] : v[Math.floor(Math.random() * v.length)] });
    const c = sim.c; sim.x = c.x; sim.z = c.z; sim.a = c.a; sim.t += dt; if (sim.t < 1) return; sim.t = 0; const e = () => (Math.random() - .5) * 8 * K, X = O[0] + (c.x + e()) / K / mpt, Y = O[1] + (c.z + e()) / K / mpt;
    fix({ lon: X / N2 * 360 - 180, lat: Math.atan(Math.sinh(PI * (1 - 2 * Y / N2))) * 180 / PI, vel: andou, rumo: ((c.a + PI / 2) * 180 / PI + 360) % 360, acc: 5, t: Date.now() }) }
  try { const u = JSON.parse(localStorage.getItem('kwid_ult') || 'null'); if (u && !/[?&]sim=1/.test(location.search)) { origem(u[0], u[1]); posto(u[0], u[1], u[2]) } } catch (e) {}
  return { fix, anda, curva: () => taxa, simula: (la, lo) => { if (!sim) { O = null; pos.ok = false; sim = { la, lo, t: 0 } } }, vel: () => performance.now() - tFix < 6000 ? vGps : 0, mundo, info: () => ({ O, mpt, status, nos: G && G.nos.length, ed: G && G.ed.length, pos: { ...pos }, sim: sim && [sim.x, sim.z, sim.a], alvo: alvo && [alvo.x, alvo.z, alvo.a], tri: [borda, rua, marca, area, pred].map(m => m.geometry.attributes.position ? m.geometry.attributes.position.count / 3 : 0) }) };
}
