// carro3d.js - o Kwid em 3D do painel: luzes, modo por dentro (bateria e energia) e rodas girando.
// So desenha. Nao manda nada para o carro.
import * as T from './three.min.js?v=954c1c22';
T.ColorManagement.enabled = false;
const LAMP = {  // lado esquerdo do carro (z negativo); o direito e o espelho. n = para onde a lampada aponta
  drl1: [[1.729, .792, -.452], [.735, .592, -.329]], drl2: [[1.663, .803, -.571], [.76, .528, -.38]],
  baixo: [[1.693, .602, -.648], [.881, -.051, -.471]], alto: [[1.744, .593, -.556], [.859, -.039, -.51]],
  seta_f: [[1.694, .771, -.556], [.751, .526, -.399]], seta_m: [[.62, .97, -.85], [.6, 0, -.8]],
  lanterna: [[-1.618, .941, -.6], [-.903, .179, -.391]], freio: [[-1.606, .942, -.628], [-.886, .205, -.416]],
  re: [[-1.624, .936, -.588], [-.916, .132, -.378]], seta_t: [[-1.647, .93, -.527], [-.948, .047, -.315]],
  freio3: [[-1.431, 1.303, 0], [-.77, .639, 0]]
};
// vista: [giro, altura, distancia, abertura, para onde olha (na frente do carro), altura do olhar]
const VISTA = { tras: [3.17, .2, 7.7, 54, 1.5, 1.12], frente: [-.62, .16, 7.6, 26, 0, .6], dentro: [-.72, .5, 9.3, 26, 0, .5] };
const curto = n => n.replace(/^Rua /, 'R. ').replace(/^Avenida /, 'Av. ').replace(/^Travessa /, 'Tv. ').replace(/^Alameda /, 'Al. ').replace(/^Rodovia /, 'Rod. ').replace(/^Estrada /, 'Estr. ').replace(/^Praça /, 'Pça. ');
const lim = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t;

export async function monta(el) {
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.outputColorSpace = T.LinearSRGBColorSpace;
  let pr = Math.min(devicePixelRatio || 1, 1.5); r.setPixelRatio(pr);
  const buf = await (await fetch('./kwid3d.glb?v=55eb62f8').then(x => { if (!x.ok) throw new Error('sem o arquivo do carro'); return x })).arrayBuffer();
  const dv = new DataView(buf), jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), B0 = 28 + jl;
  const bv = i => { const v = J.bufferViews[i]; return new Uint8Array(buf, B0 + v.byteOffset, v.byteLength) };
  const arr = i => { const a = J.accessors[i]; return new ({ 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array })[a.componentType](buf, B0 + J.bufferViews[a.bufferView].byteOffset, a.count * ({ VEC3: 3, VEC2: 2, SCALAR: 1 })[a.type]) };
  const tex = await Promise.all(J.images.map(async m => {
    const t = new T.Texture(await createImageBitmap(new Blob([bv(m.bufferView)], { type: m.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    t.flipY = false; t.colorSpace = T.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t }));
  const cena = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, .3, 300), carro = new T.Group(); cena.add(carro);
  cena.add(new T.HemisphereLight(0xffffff, 0x6a7a8a, 2.6)); const sol = new T.DirectionalLight(0xffffff, 1.6); sol.position.set(2, 5, -3); cena.add(sol);

  // ---- lataria: a foto, com cada lampada acendendo pela sua mascara, e a transparencia do modo por dentro
  const U = { m: { value: tex[0] }, l: { value: tex[2] }, uF: { value: new T.Vector3() }, uT: { value: new T.Vector3() }, uS: { value: new T.Vector2() }, uX: { value: 0 }, uB: { value: 1 }, ad: { value: null } };
  // adesivo das portas da frente: retangulo medido na foto (metros, no carro). Le certo dos dois lados.
  try { const t = await new T.TextureLoader().loadAsync('./adesivo.png?v=cd59a466'); t.colorSpace = T.NoColorSpace; t.anisotropy = 8; U.ad.value = t } catch (e) { const t = new T.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; U.ad.value = t }
  const lata = new T.ShaderMaterial({ uniforms: U,
    vertexShader: 'varying vec2 u;varying vec3 p,n,v;void main(){u=uv;p=position;n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}',
    fragmentShader: `uniform sampler2D m,l,ad;uniform vec3 uF,uT;uniform vec2 uS;uniform float uX,uB;varying vec2 u;varying vec3 p,n,v;
void main(){vec4 c=texture2D(m,u);if(c.a<.5)discard;
 vec2 q=vec2(p.x+.095,p.y-.535)/vec2(.83,.222);if(p.z<0.)q.x=1.-q.x;vec4 w=texture2D(ad,q);
 if(abs(p.z)>.55&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)c.rgb=mix(c.rgb,w.rgb,w.a);
 vec3 k=texture2D(l,vec2(u.x,u.y*.5)).rgb;float s=texture2D(l,vec2(u.x,.5+u.y*.5)).r;
 float f=step(0.,p.x),st=(p.z<0.?uS.x:uS.y)*s;vec3 F=k*f,R=k*(1.-f);
 c.rgb*=uB*(1.-F.r*(1.-uF.x)*.6-R.r*(1.-max(uT.x,uT.y))*.72);
 float a=F.r*uF.x,b=max(F.g*uF.y,F.b*uF.z),d=R.r*uT.x,e=R.g*uT.y,g=R.b*uT.z;
 c.rgb=mix(c.rgb,vec3(.93,.98,1.),min(1.,a));
 c.rgb=mix(c.rgb,vec3(1.,.98,.9),min(1.,b*1.15));
 c.rgb=mix(c.rgb,vec3(1.,.07,.1),min(1.,d));
 c.rgb=mix(c.rgb,vec3(1.,.13+.35*e*e,.13+.28*e*e),min(1.,e*1.1));
 c.rgb=mix(c.rgb,vec3(1.,1.,.97),min(1.,g*1.15));
 c.rgb=mix(c.rgb,vec3(1.,.6+.2*st,.08),min(1.,st*1.1));
 float ace=min(1.,a+b+d+e+g+st),rim=pow(1.-abs(dot(normalize(n),normalize(v))),2.2),al=1.;
 if(uX>0.){vec3 vi=mix(c.rgb,vec3(.7,.9,1.),.35+.5*rim);c.rgb=mix(c.rgb,mix(vi,c.rgb,ace),uX);al=mix(1.,max(ace,.17+.63*rim),uX);}
 gl_FragColor=vec4(c.rgb,al);}` });
  const basico = J.materials.map((m, i) => i === 0 ? lata : new T.MeshBasicMaterial({ map: tex[1], side: m.doubleSided ? 2 : 0 }));
  const acX = basico[1].clone(); acX.transparent = true;   // retrovisores, rack e antena no modo por dentro
  const N = {};
  for (const n of J.nodes) {
    const p = J.meshes[n.mesh].primitives[0], g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(arr(p.attributes.POSITION), 3)); g.setAttribute('uv', new T.BufferAttribute(arr(p.attributes.TEXCOORD_0), 2)); g.setIndex(new T.BufferAttribute(arr(p.indices), 1));
    if (n.mesh === 0) g.computeVertexNormals();
    const m = new T.Mesh(g, basico[p.material]); if (n.translation) m.position.set(...n.translation); N[n.name] = m; carro.add(m);
  }
  N.carroceria.renderOrder = 5;

  // ---- luz no chao e brilho das lampadas
  const tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.NoColorSpace; return t };
  const bola = tela(128, 128, x => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.12, 'rgba(255,255,255,.62)'); g.addColorStop(.4, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128) });
  const chao = (map, w, h, x, z, cor, o = 1, ord = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, color: cor, transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, .003 + ord * .002, z); m.renderOrder = ord - 5; carro.add(m); return m };
  const sombra = tela(256, 128, x => { x.filter = 'blur(11px)'; x.fillStyle = '#fff'; x.fillRect(26, 27, 204, 74) });
  const mSombra = chao(sombra, 4.7, 2.5, 0, 0, 0x000000, .7, 1);
  const mEne = chao(sombra, 5.3, 3.3, 0, 0, 0x3fe0bd, 0, 0);
  const facho = tela(128, 128, x => { const d = x.createImageData(128, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const u = i / 127, v = j / 63.5 - 1; let s = 0; for (const c of [-.3, .3]) { const w = .1 + .34 * u, q = (v - c * (1 + .15 * u)) / w; s += Math.exp(-q * q) } const k = Math.min(1, u / .05) * (1 - u) ** 1.6 / (.55 + 1.3 * u) * Math.min(1, (1 - Math.abs(v)) * 5); d.data.set([255, 255, 255, Math.min(255, 255 * s * k * .75)], 4 * (j * 128 + i)) } x.putImageData(d, 0, 0) });
  const mFacho = chao(facho, 3.6, 3.4, 3.62, 0, 0xfff3d6, 0, 2), mTras = chao(bola, 2.6, 3.2, -2.35, 0, 0xff2030, 0, 2), mRe = chao(bola, 3, 3, -2.7, 0, 0xffffff, 0, 3);
  const brilhos = [];
  const brilho = (nome, cor, tam, lado, canal) => { const [p, n] = LAMP[nome], s = lado; const k = new T.Sprite(new T.SpriteMaterial({ map: bola, color: cor, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));
    k.position.set(p[0] + n[0] * .03, p[1] + n[1] * .03, (p[2] + n[2] * .03) * s); k.scale.setScalar(tam); k.renderOrder = 9; carro.add(k); brilhos.push({ k, n: new T.Vector3(n[0], n[1], n[2] * s), canal, lado }) };
  for (const s of [1, -1]) {
    brilho('drl1', 0xcfe6ff, .38, s, 'drl'); brilho('drl2', 0xcfe6ff, .32, s, 'drl'); brilho('baixo', 0xfff0cf, .72, s, 'baixo'); brilho('alto', 0xf4f7ff, .95, s, 'alto');
    brilho('seta_f', 0xff9a1a, .55, s, 'seta'); brilho('seta_m', 0xff9a1a, .26, s, 'seta'); brilho('seta_t', 0xff9a1a, .42, s, 'seta');
    brilho('lanterna', 0xff1a2a, .42, s, 'lanterna'); brilho('freio', 0xff2030, .66, s, 'freio'); brilho('re', 0xffffff, .4, s, 're');
  }
  brilho('freio3', 0xff2030, .45, 1, 'freio');

  // ---- por dentro: bateria (72 celulas), motor na frente e os cabos por onde a energia passa
  const dentro = new T.Group(); dentro.visible = false; carro.add(dentro);
  const fosco = (c, o) => new T.MeshLambertMaterial({ color: c, ...o });
  const caixa = (w, h, d, x, y, z, mt) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mt); m.position.set(x, y, z); dentro.add(m); return m };
  const BX = -.33, cx = 12, cz = 6, pas = .108, pz = .172;
  caixa(cx * pas + .07, .035, cz * pz + .07, BX, .262, 0, fosco(0x2a3744));
  for (const z of [-1, 1]) caixa(cx * pas + .07, .1, .022, BX, .3, z * (cz * pz / 2 + .024), fosco(0x3d4d5e));
  for (const x of [-1, 1]) caixa(.022, .1, cz * pz + .07, BX + x * (cx * pas / 2 + .024), .3, 0, fosco(0x3d4d5e));
  const cel = new T.InstancedMesh(new T.BoxGeometry(pas * .84, .17, pz * .88), fosco(0xffffff), cx * cz), M4 = new T.Matrix4();
  for (let i = 0; i < cx * cz; i++) { const a = Math.floor(i / cz), b = i % cz; cel.setMatrixAt(i, M4.makeTranslation(BX + (a - (cx - 1) / 2) * pas, .37, (b - (cz - 1) / 2) * pz)); cel.setColorAt(i, new T.Color(0x22303d)) }
  dentro.add(cel);
  const mMotor = fosco(0x7f909f), cil = (r1, h, x, y, z, eixo, mt) => { const m = new T.Mesh(new T.CylinderGeometry(r1, r1, h, 28), mt); if (eixo === 'z') m.rotation.x = Math.PI / 2; if (eixo === 'x') m.rotation.z = Math.PI / 2; m.position.set(x, y, z); dentro.add(m); return m };
  cil(.165, .4, 1.2, .43, .06, 'z', mMotor); cil(.18, .05, 1.2, .43, -.16, 'z', fosco(0x5b6b7a)); cil(.13, .16, 1.2, .4, .33, 'z', fosco(0x5b6b7a)); caixa(.36, .14, .42, 1.16, .68, .03, fosco(0x6f8192));
  const Uf = { t: { value: 0 }, c: { value: new T.Color(0x3fe0bd) }, i: { value: 0 } };
  const Ue = { t: Uf.t, c: Uf.c, i: { value: 0 } };   // eixos: so tem energia andando, nao na tomada
  const corrente = (pts, raio, rep, uni) => { const cu = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), L = cu.getLength();
    const m = new T.Mesh(new T.TubeGeometry(cu, 48, raio, 10), new T.ShaderMaterial({ uniforms: { ...uni, L: { value: L * rep } }, transparent: true, depthTest: false,
      vertexShader: 'varying vec2 u;varying vec3 n;void main(){u=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float t,i,L;uniform vec3 c;varying vec2 u;varying vec3 n;void main(){float s=fract(u.x*L-t),d=smoothstep(0.,.55,s)*(1.-smoothstep(.8,1.,s)),h=.65+.35*abs(normalize(n).z);vec3 b=vec3(.5,.3,.14)*h;vec3 k=mix(b,mix(c*.72,mix(c,vec3(1.),.7*d*d),d),i);gl_FragColor=vec4(k*h+c*d*i*.3,1.);}' }));
    m.renderOrder = 7; dentro.add(m); return m };
  const cb = BX + cx * pas / 2 + .03;
  for (const z of [-.13, .13]) corrente([[cb, .34, z], [cb + .22, .33, z], [.86, .42, z * .9], [1.02, .62, z * .7]], .04, 4.2, Uf);
  for (const z of [-1, 1]) corrente([[1.2, .4, z * .3], [1.21, .34, z * .45], [1.2115, .29, z * .66]], .042, 5, Ue);
  const Uc = { t: { value: 0 }, c: { value: new T.Color(0x3fb4ff) }, i: { value: 1 } }, cabo = corrente([[1.86, .78, 0], [1.6, .82, 0], [1.3, .8, 0], [1.02, .68, 0]], .042, 4.2, Uc);

  // ---- textos por cima (carga na bateria, potencia no motor)
  const cv = r.domElement; el.prepend(cv);
  let rua = null, via = { estado: 'gps', rua: '', prox: null }; try { const M = await import('./rua.js?v=84208380'); rua = M.criaRua(cena, v => { via = v }) } catch (e) { via.estado = 'fora'; console.warn('ruas fora:', e) }
  let viz = null; try { const M = await import('./vizinhos.js?v=b331a749'); viz = M.criaVizinhos(cena) } catch (e) { console.warn('vizinhos fora:', e) }   // carros que a camera ve
  let calc = null; if (rua && !/[?&]sim=1/.test(location.search)) try { const M = await import('./sensor.js?v=317b9318'); calc = M.criaCalculo((w, dt, q) => { if (!car.re) rua.gira(w, dt, q) }); M.ligaSensor(calc) } catch (e) { console.warn('sensor fora:', e) }
  const rot = c => { const d = document.createElement('div'); d.className = 'c3r ' + c; d.hidden = true; el.append(d); return d }, rBat = rot('bat3'), rMot = rot('mot3'), rEsq = rot('via3'), rDir = rot('via3');

  // ---- estado
  const man = { drl: true, farol: 0, lanterna: false, freio: false, re: false, seta: '' };   // o que foi ligado no botao
  const car = { vel: 0, kw: null, soc: null, plugue: 0, marcha: null, freio: false, re: false }; // o que o carro informou
  const at = { drl: 0, baixo: 0, alto: 0, lanterna: 0, freio: 0, re: 0, se: 0, sd: 0, x: 0, e: 0 };
  let raio = false, dia = false, ativo = true, base = 'tras', az = VISTA.tras[0], elv = VISTA.tras[1], cz4 = VISTA.tras.slice(2), volante = 0, balanco = 0, rola = 0, empina = 0, luzRua = 0, suja = true, giro = 0, pisca0 = 0, fluxoT = 0, rapido = 0, api = null;
  const corE = new T.Color(0x3fe0bd), alvoE = new T.Color(), V = new T.Vector3(), D = new T.Vector3(), K = new T.Color();
  function corEnergia(kw) { // verde = economico, amarelo = medio, vermelho = gastando muito, azul = recuperando
    if (kw > .3) return alvoE.set(0x2f9dff);
    const g = Math.max(0, -kw); if (g < 8) return alvoE.set(0x2fe08a);
    return g < 15 ? alvoE.set(0x2fe08a).lerp(K.set(0xffc02e), (g - 8) / 7) : alvoE.set(0xffc02e).lerp(K.set(0xff2f3a), Math.min(1, (g - 15) / 9)) }
  function pintaBateria(t) {
    const s = car.soc; if (s == null) { for (let i = 0; i < cx * cz; i++) cel.setColorAt(i, K.set(0x22303d)); cel.instanceColor.needsUpdate = true; return }
    const cheio = s > 30 ? 0x2fe08a : s > 15 ? 0xffc02e : 0xff3b45, n = s / 100 * cx * cz, onda = car.kw != null && Math.abs(car.kw) > .3 ? (car.kw > 0 ? -1 : 1) : 0;
    for (let i = 0; i < cx * cz; i++) { const q = lim(n - i, 0, 1), a = Math.floor(i / cz), b = onda ? .86 + .14 * Math.sin(a * .8 - onda * t * 5) : .92; K.set(cheio).multiplyScalar(b * .95); alvoE.set(0x1d2934).lerp(K, q); cel.setColorAt(i, alvoE) }
    cel.instanceColor.needsUpdate = true }
  // ---- dedos: um gira o carro, dois aproximam e afastam (e tambem giram). Dois toques voltam a camera para o lugar.
  const dedos = new Map(); let solto = false, ultToque = 0, zoom = 1, zAlvo = 1, azV = 0, elV = 0, ref = null, toque = null, ultTap = 0; const ZMIN = .5, ZMAX = 2.4;
  try { zoom = zAlvo = lim(+localStorage.getItem('kwid_zoom') || 1, ZMIN, ZMAX) } catch (e) { }
  const guardaZoom = () => { try { localStorage.setItem('kwid_zoom', zAlvo.toFixed(2)) } catch (e) { } }, avisaCam = () => { if (api && api.aoMexer) api.aoMexer(solto || Math.abs(Math.log(zAlvo)) > .06) };
  const mao = () => { const p = [...dedos.values()].slice(0, 2), a = p[0], b = p[1] || a; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: p[1] ? Math.max(40, Math.hypot(a.x - b.x, a.y - b.y)) : 0 } };
  const centra = () => { clearTimeout(ve.t); base = raio ? 'dentro' : 'tras'; solto = false; azV = elV = 0; zAlvo = 1; guardaZoom(); suja = true; avisaCam() };
  const largou = e => { if (!dedos.delete(e.pointerId)) return; ultToque = performance.now(); suja = true; if (dedos.size) { ref = mao(); azV = elV = 0; return } ref = null; if (ultToque - (toque?.mov || 0) > 70) azV = elV = 0; guardaZoom();
    if (toque && toque.n === 1 && !toque.andou && ultToque - toque.t < 280 && e.type === 'pointerup') { if (ultToque - ultTap < 380) { ultTap = 0; centra() } else ultTap = ultToque } avisaCam() };
  cv.addEventListener('pointerdown', e => { if (e.button) return; if (!dedos.size) toque = { t: performance.now(), n: 0, andou: 0, x: e.clientX, y: e.clientY, mov: 0 }; dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); toque.n = Math.max(toque.n, dedos.size); try { cv.setPointerCapture(e.pointerId) } catch (x) { } ref = mao(); azV = elV = 0; ultToque = performance.now(); suja = true });
  cv.addEventListener('pointermove', e => { const d = dedos.get(e.pointerId); if (!d) return; d.x = e.clientX; d.y = e.clientY; const m = mao(), t = performance.now(); if (!toque.andou) { if (toque.n < 2 && Math.hypot(d.x - toque.x, d.y - toque.y) < 7) return; toque.andou = 1; ref = m; toque.mov = t; return }
    const px = 3.6 / Math.max(320, Math.min(W, H * 1.4)), da = (m.x - ref.x) * px, de = (m.y - ref.y) * px * .62, dt = Math.max(4, t - toque.mov) / 1000; if (ref.d && m.d) zAlvo = lim(zAlvo * ref.d / m.d, ZMIN, ZMAX);
    if (da || de) { solto = true; az += da; elv = lim(elv + de, .03, 1.38); const f = Math.min(1, dt * 22); azV += (lim(da / dt, -9, 9) - azV) * f; elV += (lim(de / dt, -5, 5) - elV) * f } toque.mov = t; ref = m; ultToque = t; suja = true });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, largou);
  cv.addEventListener('wheel', e => { e.preventDefault(); zAlvo = lim(zAlvo * Math.exp(lim(e.deltaY, -160, 160) * .0016), ZMIN, ZMAX); ultToque = performance.now(); suja = true; guardaZoom(); avisaCam() }, { passive: false });
  const ve = (v, seg = 0) => { base = v; solto = false; azV = elV = 0; avisaCam(); clearTimeout(ve.t); if (seg) ve.t = setTimeout(() => { base = raio ? 'dentro' : 'tras'; suja = true }, seg * 1000); suja = true };
  let pronto = false, W = 0, H = 0, topo = 0; const mede = () => { const b = el.getBoundingClientRect(); if (b.width > 10 && b.height > 10 && (Math.abs(b.width - W) > 1 || Math.abs(b.height - H) > 1)) { W = b.width; H = b.height; r.setPixelRatio(pr); r.setSize(W, H); cam.aspect = W / H; suja = true; { const t = document.querySelector('.topo3'); topo = t ? Math.max(0, t.getBoundingClientRect().bottom - b.top + 6) : 0 } if (pronto) desenha(ult + passo) } };
  new ResizeObserver(mede).observe(el); mede();

  // se o tablet derrubar a placa de video (memoria cheia, tela apagada), some com o quadro e volta sozinho
  cv.addEventListener('webglcontextlost', () => { cv.style.visibility = 'hidden' }); cv.addEventListener('webglcontextrestored', () => { cv.style.visibility = ''; suja = true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) suja = true });
  let ult = 0, ultDes = 0, lento = 0, custo = 0, passo = 32, folga = 0;
  let morto = false, perdido = 0; function quadro(t) { if (morto) return; requestAnimationFrame(quadro); desenha(t) }
  // a placa de video caiu e nao voltou: avisa o painel, que monta tudo de novo
  const vigia = setInterval(() => { perdido = r.getContext().isContextLost() ? perdido + 1 : 0; if (perdido > 2) { clearInterval(vigia); morto = true; ativo = false; if (api && api.aoPerder) api.aoPerder() } }, 2500);
  function desenha(t) {
    const mexe = dedos.size > 0 || Math.abs(azV) + Math.abs(elV) > .02 || Math.abs(zAlvo - zoom) > .004; if (!ativo || !W || t - ult < (mexe ? 16 : passo) - 4 || cv.style.visibility) return;
    const real = t - ult, dt = Math.min(.1, real / 1000); ult = t;
    // luzes: o botao OU o carro acende
    const pis = man.seta ? (((t - pisca0) % 760) < 400 ? 1 : 0) : 0, freio = man.freio || car.freio, re = man.re || car.re;
    const al = { drl: man.drl ? 1 : 0, baixo: man.farol ? 1 : 0, alto: man.farol === 2 ? 1 : 0, lanterna: man.lanterna || man.farol ? 1 : 0, freio: freio ? 1 : 0, re: re ? 1 : 0,
      se: man.seta === 'esq' || man.seta === 'alerta' ? pis : 0, sd: man.seta === 'dir' || man.seta === 'alerta' ? pis : 0, x: raio ? 1 : 0, e: car.kw != null && Math.abs(car.kw) > .3 ? lim(.7 + Math.abs(car.kw) / 40, 0, 1) : 0 };
    let anda = suja; suja = false;
    for (const k in at) { const d = al[k] - at[k]; if (Math.abs(d) > .004) { at[k] += d * Math.min(1, dt * (k === 'x' ? 5 : k === 'e' ? 4 : 16)); anda = true } else at[k] = al[k] }
    { const [a, e, ...q] = VISTA[base]; q.forEach((v, i) => { const d = v - cz4[i]; if (Math.abs(d) > .004) { cz4[i] += d * Math.min(1, dt * 3.2); anda = true } });
      const z = Math.log(zAlvo / zoom); if (Math.abs(z) > .0015) { zoom *= Math.exp(z * (1 - Math.exp(-dt * 16))); anda = true } else zoom = zAlvo;
      if (!dedos.size) { if (Math.abs(azV) + Math.abs(elV) > .02) { az += azV * dt; elv = lim(elv + elV * dt, .03, 1.38); const f = Math.exp(-dt * 4.2); azV *= f; elV *= f; anda = true } else azV = elV = 0;
        if (solto && (car.vel || 0) > 8 && t - ultToque > 7000) { solto = false; azV = elV = 0; avisaCam() } // andando, a camera volta sozinha para tras do carro
        if (!solto) { const e1 = base === 'tras' ? e + .17 * Math.max(0, Math.log(zoom)) : e; let d = (a - az) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) + Math.abs(e1 - elv) > .002) { const f = 1 - Math.exp(-dt * 3.4); az += d * f; elv += (e1 - elv) * f; anda = true } } } }
    const vms = (car.vel ?? (rua ? rua.vel() * 3.6 : 0)) / 3.6; if (rua && rua.anda(dt, car.re ? 0 : vms, dia, cam)) anda = true; if (viz && viz.anda(dt, vms, !raio && base === 'tras', cam)) anda = true;
    { // roda da frente esterca o tanto da curva; a camera chega um pouco depois; a lataria inclina para fora e abaixa a frente na freada
      const m = rua ? rua.movimento() : { v: 0, w: 0, k: 0, ac: 0 }; volante += (lim(Math.atan(2.42 * m.k), -.6, .6) - volante) * Math.min(1, dt * 12); balanco = lim((balanco + m.w * dt) * Math.exp(-dt * 1.5), -.55, .55); if (Math.abs(balanco) < .0008) balanco = 0; else anda = true;
      rola += (lim(-m.v * m.w * .011, -.04, .04) - rola) * Math.min(1, dt * 5); empina += (lim(m.ac * .008, -.022, .022) - empina) * Math.min(1, dt * 4); carro.rotation.set(rola, 0, empina); for (const n in N) if (/^roda/.test(n) && N[n].position.x > .5) { N[n].rotation.order = 'YXZ'; N[n].rotation.y = -volante } }
    if (vms > .25) { giro -= (car.re ? -1 : 1) * Math.min(9, vms / .29) * dt; for (const n in N) if (n.startsWith('roda')) N[n].rotation.z = giro; anda = true }
    if (at.e > 0) { corE.lerp(corEnergia(car.kw), Math.min(1, dt * 5)); if (raio || at.x > 0) { fluxoT += (car.kw > 0 ? -1 : 1) * dt * lim(.6 + Math.abs(car.kw) / 9, .6, 3.6); anda = true } }
    if (!anda && t - ultDes < 1200) { lento = 0; return } ultDes = t;
    U.uF.value.set(at.drl, at.baixo, at.alto); U.uT.value.set(at.lanterna, at.freio, at.re); U.uS.value.set(at.se, at.sd); U.uX.value = at.x; luzRua += ((rua && !dia ? rua.luz() : 0) - luzRua) * Math.min(1, dt * 7); { const b = dia ? 1.04 : .9 + .2 * luzRua; U.uB.value = b; basico.forEach((m, i) => { if (i) m.color.setScalar(b) }) }
    const x = at.x > 0; lata.transparent = x; N.estrutura.visible = N.forro.visible = !x; dentro.visible = x; acX.opacity = 1 - .72 * at.x; for (const n in N) if (/^(retro|rack|antena)/.test(n)) { N[n].material = x ? acX : basico[1]; N[n].renderOrder = x ? 6 : 0 }
    if (x) { pintaBateria(t / 1000); Uf.t.value = fluxoT; Uf.c.value.copy(corE); Uf.i.value = at.e; Ue.i.value = car.plugue ? 0 : at.e; mMotor.emissive.copy(corE).multiplyScalar(at.e * .4); cabo.visible = !!car.plugue && car.kw > .3; Uc.t.value = t / 700 }
    mEne.material.color.copy(corE); mEne.material.opacity = at.e * (dia ? .38 : .3); mSombra.material.opacity = dia ? .5 : .75;
    mFacho.material.opacity = (dia ? .35 : .5) * at.baixo + .25 * at.alto; { const q = dia ? 1.2 : 2.3 + 1.1 * at.alto; mFacho.scale.set(q, 1 + (q - 1) * .45, 1); mFacho.position.x = 1.82 + 1.8 * q } mTras.material.opacity = Math.max(at.lanterna * .16, at.freio * .42); mRe.material.opacity = at.re * .38;
    // camera: fica atras, abre e se afasta um pouco com a velocidade, atrasa na curva; com o dedo gira em volta do carro
    const gk = base === 'tras' ? lim(Math.cos(az - VISTA.tras[0]) * 1.8 - .8, 0, 1) : 1, vv = base === 'tras' ? 1 - Math.exp(-vms / 14) : 0; rapido += (vv - rapido) * Math.min(1, dt * 1.6);
    const R = (cz4[0] * (1 + .1 * rapido) + (base === 'tras' ? empina * 14 : 0)) * zoom * Math.max(1, 1.05 / (W / H)), lg = base === 'tras' && !solto ? balanco * gk : 0, aq = az - lg, ox = cz4[2] * gk * Math.cos(lg) * Math.min(1.4, zoom), oz = -cz4[2] * gk * Math.sin(lg), oy = mix(.72, cz4[3], gk);
    cam.fov = cz4[1] + 7 * rapido; cam.position.set(ox + Math.cos(aq) * Math.cos(elv) * R, Math.max(.35, oy + Math.sin(elv) * R), oz + Math.sin(aq) * Math.cos(elv) * R); cam.lookAt(ox, oy, oz); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (rua) rua.ceu(cam);
    for (const b of brilhos) { const v = b.canal === 'seta' ? (b.lado > 0 ? at.se : at.sd) : at[b.canal]; const f = v > .01 ? lim((D.copy(cam.position).sub(b.k.position).normalize().dot(b.n) - .05) * 2.4, 0, 1) : 0; b.k.visible = f > 0; b.k.material.opacity = v * f * (dia ? .7 : .9) * (1 - .55 * at.x) }
    for (const [d, p] of [[rBat, [BX - .35, .62, 0]], [rMot, [1.25, 1.02, 0]]]) { const on = at.x > .6; d.hidden = !on; if (on) { V.set(...p).project(cam); d.style.transform = `translate(${((V.x + 1) / 2 * W).toFixed(1)}px,${((1 - V.y) / 2 * H).toFixed(1)}px) translate(-50%,-100%)` } }
    { const p = rua && !raio && base === 'tras' && via.estado === 'ok' && Math.cos(az - VISTA.tras[0]) > .8 && via.prox, perto = p && p.m < 140; let xe = -1e9; // placas com o nome das ruas da proxima esquina
      for (const [d, s, lado] of [[rEsq, p && p.esq, 'esq'], [rDir, p && p.dir, 'dir']]) { let on = !!(perto && s && s.nome);
        if (on) { const l = p.no.l + 7; V.set(p.no.x + Math.cos(s.a) * l, 1.1, p.no.z + Math.sin(s.a) * l).applyMatrix4(rua.mundo.matrixWorld); on = V.x > -1.5; V.project(cam); if (Math.abs(V.y) > .96) on = false }
        d.hidden = !on; if (!on) continue; const tx = curto(s.nome); if (d.dataset.n !== tx) { d.dataset.n = tx; d.innerHTML = lado === 'esq' ? '<i>←</i><b></b>' : '<b></b><i>→</i>'; d.querySelector('b').textContent = tx; d.classList.toggle('nao', !s.pode); d.larg = 0 }
        const w = (d.larg ||= (d.alt = d.offsetHeight, d.offsetWidth)) / 2 + 10, x = Math.max(xe + w + 6, lim((V.x + 1) / 2 * W, w, W - w)), y = Math.max((1 - V.y) / 2 * H, topo + d.alt); d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; if (lado === 'esq') xe = x + w; d.style.opacity = lim((140 - p.m) / 30, 0, 1) } }
    r.render(cena, cam);
    // tablet lento: primeiro baixa a nitidez, depois os quadros por segundo
    if (mexe) return; custo = custo * .9 + Math.min(200, real) * .1; if (passo === 32 && folga >= 0 && real < 60) { if (custo < 37 && vms > 1 ? ++folga > 200 : (folga = 0)) { passo = 16; folga = -1; custo = 16 } } // sobra folga: passa para 60 quadros por segundo
    if (custo > passo * 1.7) { if (++lento > 45) { lento = 0; if (passo === 16) passo = 32; else if (pr > .75) { pr = pr > 1 ? Math.max(1, pr - .5) : .75; W = 0; mede() } else if (passo < 60) passo = 66; custo = passo } } else lento = 0;
  }
  pronto = true; requestAnimationFrame(quadro);
  const nf = (x, c) => x.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  return api = {
    aoMexer: null, aoPerder: null, centra, camera: () => ({ az, elv, zoom, solto, azV }),
    dados(d) { // marcha: 1 parado, 2 re, 3 neutro, 4 andar
      const lento_ = (d.vel ?? 0) < 25; car.vel = d.vivo && d.vel != null ? d.vel : null; car.kw = d.vivo ? d.kw : null; car.plugue = d.plugue; car.marcha = d.vivo ? d.marcha : null;
      const re0 = car.re; car.re = !!d.vivo && d.marcha === 2 && lento_; if (car.re && !re0 && rua) rua.deuRe(); car.freio = !!d.vivo && (d.freio === 2 || d.freio === 4 || d.luzfreio === 1);
      if (car.soc !== d.soc || dia !== !!d.dia) suja = true; car.soc = d.soc; dia = !!d.dia;
      rBat.textContent = d.soc == null ? '' : nf(d.soc, 0) + '%'; rMot.textContent = car.kw == null || Math.abs(car.kw) < .3 ? '' : nf(Math.abs(car.kw), 1) + ' kW';
      rMot.style.color = '#' + corEnergia(car.kw || 0).getHexString() },
    luz(n) { // aperta o botao: liga ou desliga
      if (n === 'farol') man.farol = (man.farol + 1) % 3; else if (['esq', 'dir', 'alerta'].includes(n)) { man.seta = man.seta === n ? '' : n; pisca0 = performance.now() } else man[n] = !man[n];
      const lig = n === 'farol' ? man.farol : ['esq', 'dir', 'alerta'].includes(n) ? man.seta : man[n]; suja = true;
      if (lig && !raio) ve(n === 'drl' || n === 'farol' ? 'frente' : 'tras', n === 'drl' || n === 'farol' ? 12 : 0); return this.estado() },
    estado: () => ({ ...man, carroRe: car.re, carroFreio: car.freio, marcha: car.marcha }),
    poe(s) { for (const k of ['drl', 'farol', 'lanterna']) if (s && k in s) man[k] = s[k]; suja = true },
    gps(p) { if (rua && !(car.re && p.vel < 7)) { if (calc && car.vel == null && p.vel != null) calc.velocidade(p.vel, performance.now()); rua.fix(p); suja = true } }, simula(la, lo) { rua && rua.simula(la, lo) }, velSim: () => rua ? rua.velSim() : null, sensor: () => calc ? calc.estado() : null,
    // velocidade na hora em que o carro responde
    vel(kmh) { car.vel = kmh; if (rua) rua.velo(car.re ? 0 : kmh / 3.6); if (calc && !car.re) calc.velocidade(kmh / 3.6, performance.now()); suja = true }, via: () => via,
    vizinhos(l, e) { if (viz) { viz.lista(l, e); suja = true } }, quemEsta: () => viz ? viz.info() : null,
    foto(l = 640) { if (!W) return null; r.render(cena, cam); const c = document.createElement('canvas'); c.width = l; c.height = Math.round(l * H / W); c.getContext('2d').drawImage(r.domElement, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .6) },
    raiox(v) { raio = v; ve(v ? 'dentro' : 'tras') }, ativo(v) { ativo = v; if (v) { suja = true; mede() } }, vista: ve,
    vistas: VISTA, info: () => ({ rua: rua && rua.info(), tri: r.info.render.triangles, chamadas: r.info.render.calls, pr, passo, custo }),
    adianta(seg) { for (let i = 0, t = ult; i < seg * 25; i++) desenha(t += 40) }
  };
}
