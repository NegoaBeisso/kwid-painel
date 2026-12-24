// vizinhos.js - os carros, motos e pessoas que a camera ve, desenhados em volta do Kwid.
// criaOlho: recebe do notebook (na rede dele) uma lista com o que e, distancia e lado. Nao recebe imagem.
// criaVizinhos: desenha essa lista na cena 3D, com movimento suave.
import * as T from './three.min.js?v=954c1c22';
const KZ = .5, KX = .78, BICO = 1.9, ATE_BICO = 1.5, MAX = 14, LONGE = 62;   // KZ e KX: unidades da cena por metro (a rua e desenhada na metade do tamanho)
const lim = (x, a, b) => Math.max(a, Math.min(b, x));

// ------------------------------------------------------------ desenho
function molde() { // junta pecas simples numa malha so, com a cor em cada ponto
  const P = [], N = [], C = [], junta = (g, cor, m, al = 1) => { g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, c = new T.Color(cor); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b, al) } };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  return {
    perfil(pts, larg, cor, chanfro = .07) { const s = new T.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); junta(new T.ExtrudeGeometry(s, { depth: larg - 2 * chanfro, bevelEnabled: true, bevelThickness: chanfro, bevelSize: chanfro, bevelSegments: 2, curveSegments: 4 }), cor, M(0, 0, -larg / 2 + chanfro)); return this },
    caixa(x, y, z, a, b, c, cor) { junta(new T.BoxGeometry(a, b, c), cor, M(x, y, z)); return this },
    roda(x, z, r, l) { junta(new T.CylinderGeometry(r, r, l, 14), 0x14181d, M(x, r, z, Math.PI / 2)); return this },
    bola(x, y, z, r, cor, sy = 1) { junta(new T.SphereGeometry(r, 12, 9), cor, M(x, y, z, 0, 0, 0, 1, sy, 1)); return this },
    sombra(a, b) { junta(new T.CircleGeometry(1, 24), 0x000000, M(0, .025, 0, -Math.PI / 2, 0, 0, a, b, 1), .42); return this },
    pronto() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 4)); return g }
  };
}
// a frente de cada um aponta para +x; comprimento usado para encostar a traseira (ou a frente) no ponto que a camera mediu
const LATA = 0xb9c6d2, VIDRO = 0x1d2a36, AMAR = 0xffb43c;
const farois = (m, x0, x1, y, z, h = .12) => { for (const s of [-1, 1]) m.caixa(x0, y, s * z, .05, h, .34, 0xff3b47).caixa(x1, y - .04, s * z, .05, h, .34, 0xffffff); return m };
const FORMA = {
  carro: { c: 3.9, m: () => farois(molde().sombra(2.35, 1.12).perfil([[-1.9, .3], [1.9, .3], [1.93, .62], [1.75, .82], [.95, .95], [-1.85, .98], [-1.95, .7]], 1.68, LATA).perfil([[-1.62, .95], [.98, .93], [.25, 1.42], [-1.15, 1.45]], 1.42, VIDRO, .1), -1.99, 1.97, .76, .6).roda(-1.2, .74, .31, .22).roda(-1.2, -.74, .31, .22).roda(1.2, .74, .31, .22).roda(1.2, -.74, .31, .22) },
  caminhao: { c: 5.4, m: () => farois(molde().sombra(3.1, 1.35).perfil([[-2.7, .7], [.95, .7], [.95, 2.6], [-2.7, 2.6]], 2.05, LATA, .05).perfil([[1.1, .45], [2.65, .45], [2.7, 1.3], [2.35, 2.05], [1.1, 2.1]], 1.95, 0x8fa1b2).caixa(2.52, 1.62, 0, .3, .5, 1.6, VIDRO), -2.78, 2.76, .8, .75, .16).roda(-1.7, .85, .42, .26).roda(-1.7, -.85, .42, .26).roda(1.9, .85, .42, .26).roda(1.9, -.85, .42, .26) },
  onibus: { c: 7, m: () => farois(molde().sombra(3.9, 1.4).perfil([[-3.45, .45], [3.4, .45], [3.5, 1.2], [3.4, 2.75], [-3.45, 2.75]], 2.15, LATA, .08).perfil([[-3.3, 1.45], [3.45, 1.45], [3.4, 2.2], [-3.3, 2.2]], 2.2, VIDRO, .03), -3.56, 3.58, .85, .8, .18).roda(-2.2, .95, .44, .26).roda(-2.2, -.95, .44, .26).roda(2.3, .95, .44, .26).roda(2.3, -.95, .44, .26) },
  moto: { c: 1.9, m: () => molde().sombra(1.05, .42).roda(-.65, 0, .31, .13).roda(.65, 0, .31, .12).perfil([[-.75, .55], [.45, .5], [.62, .85], [.2, .9], [-.7, .8]], .3, LATA, .05).perfil([[-.42, .8], [.08, .82], [.22, 1.35], [-.18, 1.45]], .44, AMAR, .09).bola(.12, 1.6, 0, .16, 0x2a3440).caixa(-.8, .72, 0, .05, .1, .18, 0xff3b47).caixa(.68, .8, 0, .05, .14, .16, 0xffffff) },
  bici: { c: 1.7, m: () => molde().sombra(.95, .36).roda(-.55, 0, .33, .06).roda(.55, 0, .33, .06).perfil([[-.5, .4], [.45, .42], [.4, .82], [-.25, .8]], .08, LATA, .02).perfil([[-.36, .85], [.02, .85], [.2, 1.35], [-.1, 1.45]], .4, AMAR, .09).bola(.1, 1.6, 0, .14, 0x2a3440) },
  pessoa: { c: .5, m: () => molde().sombra(.42, .42).perfil([[-.12, .02], [.12, .02], [.16, .85], [-.14, .85]], .34, 0x2a3440, .05).perfil([[-.15, .8], [.17, .8], [.15, 1.42], [-.13, 1.42]], .46, AMAR, .1).bola(.02, 1.6, 0, .14, 0xe2b68f) }
};

const PARADO = 1, VAI = 2, VEM = 3, CRUZA = 4;   // o que o notebook decidiu sobre cada um (0: ainda nao sabe)
export function criaVizinhos(cena) {
  const g = new T.Group(); cena.add(g); const geo = {}, livres = [], vivos = new Map(); let chegou = 0, forca = 0, eu = null; const D = new T.Vector3();
  // rastro no chao, na frente de quem anda: mostra para onde vai e com que pressa
  const seta = new T.BufferGeometry(); seta.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.5, 0, 0, .5, 1, 0, -.12, 0, 0, .5, 1, 0, .12, 1, 0, -.12], 3)); seta.setAttribute('color', new T.Float32BufferAttribute([1, 1, 1, .75, 1, 1, 1, .75, 1, 1, 1, 0, 1, 1, 1, .75, 1, 1, 1, 0, 1, 1, 1, 0], 4));
  const novo = tipo => { let v = livres.pop(); if (!v) { v = { mat: new T.MeshLambertMaterial({ vertexColors: true, transparent: true }), ms: new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide }) }; v.k = new T.Mesh(new T.BufferGeometry(), v.mat); v.s = new T.Mesh(seta, v.ms); v.k.renderOrder = v.s.renderOrder = 1; g.add(v.k, v.s) } troca(v, tipo); v.o = 0; v.a = null; v.b = 0; v.est = 0; v.k.visible = true; return v };
  const troca = (v, tipo) => { v.tipo = tipo; v.k.geometry = geo[tipo] ||= FORMA[tipo].m().pronto() }, some = (id, v) => { v.k.visible = v.s.visible = false; livres.push(v); vivos.delete(id) };
  return {
    lista(l, e) { // [id, tipo, lado (m), frente (m), vel. lado (do chao), vel. frente (em relacao ao Kwid), estado]. e: [velocidade, giro] do Kwid vistos pela camera
      chegou = performance.now(); eu = Array.isArray(e) && e.every(Number.isFinite) ? e : null; const tem = new Set();
      for (const [id, tipo, x, z, vx, vz, est = 0] of l.filter(q => FORMA[q[1]] && q[3] < LONGE).sort((a, b) => a[3] - b[3]).slice(0, MAX)) {
        tem.add(id); let v = vivos.get(id); if (!v) { v = novo(tipo); v.x = x; v.z = z; vivos.set(id, v) } if (v.tipo !== tipo) troca(v, tipo);
        v.tx = x; v.tz = z; v.vx = lim(vx, -20, 20); v.vz = lim(vz + (eu ? eu[0] : 0), -45, 45); v.est = est; v.sai = false }   // vx, vz: velocidade dele no chao
      for (const [id, v] of vivos) if (!tem.has(id)) { v.sai = true; if (vivos.size > 40) some(id, v) } },   // tela apagada: nao acumula
    anda(dt, vms, mostra, cam) { // um quadro; devolve se algo mudou
      if (!vivos.size) return false; const parou = performance.now() - chegou > 1300; forca += ((mostra ? 1 : 0) - forca) * Math.min(1, dt * 6);
      // quem esta parado anda colado no chao da tela; se a velocidade da tela e a da camera discordam muito, vale a da camera
      const meu = eu && Math.abs(vms - eu[0]) > 1.5 + .25 * eu[0] ? eu[0] : vms, gira = eu ? eu[1] * dt : 0, cg = Math.cos(gira), sg = Math.sin(gira), f = 1 - Math.exp(-dt * 5);
      for (const [id, v] of vivos) {
        v.o = lim(v.o + (v.sai || parou ? -dt * 3 : dt * 4), 0, 1); if (!v.o && (v.sai || parou)) { some(id, v); continue }
        const fixo = v.est === PARADO || !v.est, wx = fixo ? 0 : v.vx, wz = fixo ? 0 : v.vz, leva = (x, z) => { x += wx * dt; z += (wz - meu) * dt; return [x * cg - z * sg, x * sg + z * cg] };
        if (!parou) [v.tx, v.tz] = leva(v.tx, v.tz); [v.x, v.z] = leva(v.x, v.z); v.x += (v.tx - v.x) * f; v.z += (v.tz - v.z) * f;
        // para que lado esta virado: quem anda aponta para onde vai; estacionado aponta conforme o lado da rua
        const quer = v.tipo === 'pessoa' && fixo ? 0 : v.est === VAI ? Math.atan2(lim(wx, -1, 1), Math.max(3, wz)) : v.est === VEM ? Math.PI - Math.atan2(lim(wx, -1, 1), Math.max(3, -wz)) : v.est === CRUZA ? Math.atan2(wx, wz) : v.a ?? (v.x < -1.6 ? Math.PI : 0);
        if (v.a == null) v.a = quer; else { let d = quer - v.a; d = Math.atan2(Math.sin(d), Math.cos(d)); v.a += d * Math.min(1, dt * 4) }
        const c = FORMA[v.tipo].c, meio = c / 2 * Math.abs(Math.cos(v.a)), folga = (v.z - ATE_BICO) * KZ, k = v.k; k.position.set(BICO + folga + meio, 0, v.x * KX); k.rotation.y = -v.a;
        const perto = cam ? D.copy(cam.position).sub(k.position).length() : 9, some1 = lim((LONGE - v.z) / 14, 0, 1) * lim((perto - 2.2) / 2, 0, 1) * lim((v.z + 1.5) / 1.5, 0, 1); v.b += ((fixo ? 0 : 1) - v.b) * Math.min(1, dt * 5); v.mat.color.setScalar(.5 + .5 * v.b); v.mat.opacity = v.o * forca * some1 * (v.est ? 1 : .55); k.visible = v.mat.opacity > .01;
        const pressa = Math.hypot(wx, wz), comp = lim(pressa * .28, 0, 4.5), s = v.s; v.ms.opacity = v.b * v.mat.opacity * .8; s.visible = !fixo && comp > .4 && v.ms.opacity > .02; if (s.visible) { v.ms.color.setHex(v.est === VEM ? 0xff9a5c : v.est === CRUZA ? 0xffd34d : 0x5fd0ff); s.position.set(k.position.x + Math.cos(v.a) * (c / 2 + .15), .03, k.position.z + Math.sin(v.a) * (c / 2 + .15)); s.rotation.y = -v.a; s.scale.set(comp, 1, v.tipo === 'pessoa' ? .5 : v.tipo === 'moto' || v.tipo === 'bici' ? .6 : 1.5) } }
      return true },
    quantos: () => vivos.size, info: () => [...vivos].map(([id, v]) => [id, v.tipo, +v.x.toFixed(1), +v.z.toFixed(1), v.est, +v.mat.opacity.toFixed(2), Math.round(v.vz * 3.6)])
  };
}

// ------------------------------------------------------------ conversa com o notebook
export function criaOlho(aoChegar, aoMudar, relata) { // relata: o que mandar quando o notebook pedir para ver a tela
  const q = /[?&]olho=(\w+)/.exec(location.search), modo = q ? q[1] : '', URL_ = modo === 'local' ? 'http://127.0.0.1:8080/aovivo' : 'http://192.168.137.1:8080/aovivo';
  let on = false, ctl = null, tempo = 0, volta = 0, espera = 2000, est = 'desligado', n = 0; const diz = (e, k = 0) => { if (e !== est || k !== n) { est = e; n = k; aoMudar(est, n) } };
  // o notebook grava o video da rua; para saber onde foi, pede o trajeto daquele dia, que so existe neste tablet
  let dia = ''; async function entrega(k) { try { const r = await (await fetch('/trajeto?dia=' + k)).json(), pts = (r.pts || []).map(p => p.slice(0, 3)); await fetch(URL_.replace('/aovivo', '/dia'), { method: 'POST', body: JSON.stringify({ dia: k, pts }), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', ...(modo === 'local' ? {} : { targetAddressSpace: 'local' }) }) } catch (e) { console.info('trajeto:', e.message) } }
  let pedido = 0; async function mostra(p) { try { await fetch(URL_.replace('/aovivo', '/tela'), { method: 'POST', body: JSON.stringify({ pede: p, ...relata() }), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', ...(modo === 'local' ? {} : { targetAddressSpace: 'local' }) }) } catch (e) { console.info('tela:', e.message) } }
  const linha = s => { let d; try { d = JSON.parse(s) } catch (e) { return } if (d.v !== 1 || !Array.isArray(d.l)) return; const l = d.l.filter(a => Array.isArray(a) && a.length >= 6 && a.slice(2, 6).every(Number.isFinite)); aoChegar(l, d.eu); if (d.pede && d.pede !== pedido && relata) { pedido = d.pede; mostra(pedido) } if (typeof d.dia === 'string' && /^\d{8}$/.test(d.dia) && d.dia !== dia) { dia = d.dia; entrega(dia) } diz(d.estado === 'ok' ? 'ok' : d.estado === 'abrindo' ? 'abrindo' : 'semcamera', l.length) };
  async function conversa() {
    const c = ctl = new AbortController(), vigia = () => { clearTimeout(tempo); tempo = setTimeout(() => c.abort(), 7000) }; if (est !== 'semnote') diz('procurando'); tempo = setTimeout(() => c.abort(), 45000); // tempo para a pessoa responder a pergunta do Chrome
    try {
      const r = await fetch(URL_, { signal: c.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', ...(modo === 'local' ? {} : { targetAddressSpace: 'local' }) }); if (!r.ok) throw new Error('resposta ' + r.status);
      const le = r.body.getReader(), tx = new TextDecoder(); let resto = ''; espera = 2000;
      for (;;) { vigia(); const { done, value } = await le.read(); if (done) break; resto += tx.decode(value, { stream: true }); const p = resto.split('\n'); resto = p.pop(); if (resto.length > 1e5) resto = ''; if (p.length) linha(p[p.length - 1]) }
    } catch (e) { if (on && ctl === c && e.name !== 'AbortError') console.info('camera:', e.message) }
    clearTimeout(tempo); if (!on || ctl !== c) return; let neg = false; try { neg = (await navigator.permissions.query({ name: 'local-network-access' })).state === 'denied' } catch (e) {} if (!on || ctl !== c) return;
    aoChegar([]); diz(neg ? 'negado' : 'semnote'); volta = setTimeout(conversa, espera); espera = Math.min(15000, espera * 1.6) }
  // demonstracao (?olho=sim): transito de mentira
  let sim = 0; function finge() { let t = 0; const c = [[1, 'carro', .1, 14], [2, 'carro', -3.4, 55], [3, 'moto', 1.7, 9], [4, 'carro', 3.3, 22], [5, 'pessoa', 5, 17], [6, 'onibus', -3.6, 40], [7, 'carro', 3.4, 33]], v = [0, -22, 3.5, -9, -9, -17, -9]; sim = setInterval(() => { t += .1; c.forEach((o, i) => { o[3] += v[i] * .1 + (i ? 0 : Math.sin(t / 2) * .12); if (o[3] < 1 || o[3] > 60) { o[3] = v[i] < 0 ? 58 : 4; o[0] += 10 } }); aoChegar(c.map((o, i) => [...o, 0, v[i], [2, 3, 2, 1, 1, 3, 1][i]]), [9, 0]); diz('ok', c.length) }, 100) }
  // conta ao notebook onde o carro esta e a velocidade: ele precisa disso para saber quem esta parado e para montar o mapa
  let mandou = 0, indo = false; function onde(gps, kmh) { const t = performance.now(); if (!on || modo === 'sim' || indo || t - mandou < 400 || (est !== 'ok' && est !== 'semcamera')) return; mandou = t; indo = true;
    fetch(URL_.replace('/aovivo', '/onde'), { method: 'POST', body: JSON.stringify({ hora: Date.now(), gps, kmh }), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(3000), ...(modo === 'local' ? {} : { targetAddressSpace: 'local' }) }).catch(() => {}).finally(() => { indo = false }) }
  return { onde, liga(x) { if (on === x) return; on = x; clearTimeout(volta); clearTimeout(tempo); clearInterval(sim); if (ctl) { const c = ctl; ctl = null; c.abort() } if (x) { espera = 2000; modo === 'sim' ? finge() : conversa() } else { aoChegar([]); diz('desligado') } }, ligado: () => on, estado: () => [est, n] };
}
