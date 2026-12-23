// sensor.js - sente a curva pelo proprio tablet, na hora, sem esperar o GPS (que so avisa 1 vez por segundo e atrasado).
// 1o: sensor de giro. Se o tablet nao tiver, calcula pela forca de lado (acelerometro) usando a velocidade do carro.
// Funciona com o tablet preso em qualquer posicao: a gravidade diz onde e "para cima".
const esc = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mod = a => Math.hypot(...a), un = a => { const m = mod(a) || 1; return a.map(x => x / m) };
const vet = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mais = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

export function criaCalculo(saida) { // saida(w, dt, q): w em rad/s, positivo = virando para a direita; q = 1 giro de verdade, .5 calculado
  let cima = null, tG = null, tA = null, temGiro = false, tGiroOk = -1e9;
  let v = 0, tV = null, frente = null, h = [0, 0, 0], soma = [0, 0, 0], ns = 0, S = [0, 0, 0], N = 0, w = 0, aF = 0;
  try { const g = JSON.parse(localStorage.getItem('kwid_eixo') || 'null'); if (g) frente = { f: g.f, c: g.c, velho: true } } catch (e) {}
  return {
    gravidade(x, y, z) { const g = [x, y, z]; if (mod(g) > 5) cima = un(g) },
    giro(x, y, z, t) { const dt = tG == null ? 0 : Math.min(.1, (t - tG) / 1000); tG = t; if (!cima || !(dt > 0)) return; temGiro = true; tGiroOk = t; saida(-esc([x, y, z], cima), dt, 1) },
    acel(x, y, z, t, soCima) { // forca total sentida pelo tablet (gravidade + movimento)
      const f = [x, y, z], dt = tA == null ? 0 : Math.min(.1, (t - tA) / 1000); tA = t; if (!cima) { cima = un(f); return } if (!(dt > 0)) return;
      const cru = mais(f, cima, -esc(f, cima)), calmo = mod(cru) < 1.3 && Math.abs(aF) < 1; cima = un(mais(un(f), cima, (1 - Math.min(1, dt / (soCima ? 3 : calmo ? 6 : 40))) / Math.min(1, dt / (soCima ? 3 : calmo ? 6 : 40)))); if (soCima || t - tGiroOk < 2000) return;
      const k = Math.min(1, dt / .14); h = mais(h, mais(cru, h, -1), k); soma = mais(soma, cru, 1); ns++;
      if (!frente) return; if (frente.velho) { if (esc(frente.c, cima) < .985) { frente = null; return } }
      const dir = un(vet(frente.f, cima)), lado = esc(h, dir), alvo = v > 1.2 ? Math.max(-1.1, Math.min(1.1, lado / Math.max(2, v))) : 0; w = alvo; saida(w, dt, .5) },
    velocidade(nv, t) { // o carro freando ou acelerando ensina para que lado do tablet fica a frente do carro
      if (tV != null && t > tV && t - tV < 1500) { const dt = (t - tV) / 1000, a = (nv - v) / dt; aF = aF * .5 + a * .5; if (ns > 3 && cima && Math.abs(a) > .5 && Math.abs(a) < 6) { S = mais(S, soma, a * dt / ns); N += a * a * dt; const m = mod(S) / Math.max(.01, N); if (N > 9 && m > .45 && m < 1.6) { const f = un(mais(S, cima, -esc(S, cima))); frente = { f, c: cima.slice() }; if (N > 60) { S = S.map(q => q / 2); N /= 2 } try { localStorage.setItem('kwid_eixo', JSON.stringify(frente)) } catch (e) {} } } }
      soma = [0, 0, 0]; ns = 0; v = nv; tV = t },
    estado: () => temGiro ? 'giro' : frente && tA != null ? 'calculado' : tA != null ? 'aprendendo' : 'sem'
  } }

export function ligaSensor(calc) { // liga os sensores do tablet que existirem
  const abre = (nome, hz, f) => { try { if (!(nome in window)) return; const s = new window[nome]({ frequency: hz }); s.addEventListener('reading', () => f(s)); s.addEventListener('error', () => { try { s.stop() } catch (e) {} }); s.start(); return s } catch (e) {} };
  let grav = false; let giro = false; abre('GravitySensor', 20, s => { if (giro) { grav = true; calc.gravidade(s.x, s.y, s.z) } });
  abre('Gyroscope', 60, s => { giro = true; calc.giro(s.x, s.y, s.z, s.timestamp) }); abre('Accelerometer', 60, s => { if (giro && grav) return; calc.acel(s.x, s.y, s.z, s.timestamp, giro) }) }
