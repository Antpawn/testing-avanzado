'use strict';
/**
 * Modelos de crecimiento de confiabilidad (familia de modelos que implementan SMERFS / CASRE):
 *  - Goel-Okumoto (NHPP exponencial, estocástico):  μ(t) = a (1 − e^(−b t))
 *  - Musa-Okumoto (Poisson logarítmico):             μ(t) = ln(λ0 θ t + 1) / θ
 * Ambos se ajustan por máxima verosimilitud con los instantes de falla t1..tn observados hasta T.
 */
const ln = Math.log;

/** Nelder-Mead mínimo para maximizar funciones de 2 parámetros (en espacio logarítmico). */
function nelderMead(f, x0, { iter = 600, paso = 0.5 } = {}) {
  let s = [x0, [x0[0] + paso, x0[1]], [x0[0], x0[1] + paso]].map((x) => ({ x, v: f(x) }));
  for (let k = 0; k < iter; k++) {
    s.sort((a, b) => a.v - b.v);
    const [m, , w] = [s[0], s[1], s[2]];
    const c = [(s[0].x[0] + s[1].x[0]) / 2, (s[0].x[1] + s[1].x[1]) / 2];
    const punto = (t) => [c[0] + t * (w.x[0] - c[0]), c[1] + t * (w.x[1] - c[1])];
    const r = { x: punto(-1) }; r.v = f(r.x);
    if (r.v < m.v) { const e = { x: punto(-2) }; e.v = f(e.x); s[2] = e.v < r.v ? e : r; continue; }
    if (r.v < s[1].v) { s[2] = r; continue; }
    const cc = { x: punto(0.5) }; cc.v = f(cc.x);
    if (cc.v < w.v) { s[2] = cc; continue; }
    s = s.map((p, i) => (i === 0 ? p : (() => { const x = [(p.x[0] + m.x[0]) / 2, (p.x[1] + m.x[1]) / 2]; return { x, v: f(x) }; })()));
  }
  s.sort((a, b) => a.v - b.v);
  return s[0];
}

/** R = número de réplicas (ciclos de prueba independientes) cuyos instantes de falla se combinan en `tiempos`. */
function goelOkumoto(tiempos, T, R = 1) {
  const n = tiempos.length, st = tiempos.reduce((a, b) => a + b, 0);
  if (n < 2) return null;
  // Ecuación de verosimilitud para b: n/b − Σt − n T e^(−bT) / (1 − e^(−bT)) = 0 (bisección en escala log)
  const g = (b) => n / b - st - (n * T * Math.exp(-b * T)) / (1 - Math.exp(-b * T));
  let lo = 1e-9, hi = 50;
  if (g(lo) * g(hi) > 0) return null; // los datos no muestran crecimiento de confiabilidad
  for (let i = 0; i < 200; i++) { const mid = Math.sqrt(lo * hi); if (g(lo) * g(mid) <= 0) hi = mid; else lo = mid; }
  const b = Math.sqrt(lo * hi), a = n / (R * (1 - Math.exp(-b * T)));
  const mu = (t) => a * (1 - Math.exp(-b * t));
  const lambda = (t) => a * b * Math.exp(-b * t);
  const ll = tiempos.reduce((s, t) => s + ln(a * b) - b * t, 0) - R * mu(T);
  return { nombre: 'Goel-Okumoto', parametros: { a, b }, mu, lambda, ll, aic: 4 - 2 * ll, residuales: a - n / R };
}

function musaOkumoto(tiempos, T, R = 1, inicio = null) {
  const nll = ([l0, th]) => {
    const L0 = Math.exp(l0), TH = Math.exp(th);
    return -(tiempos.reduce((s, t) => s + ln(L0 / (L0 * TH * t + 1)), 0) - (R * ln(L0 * TH * T + 1)) / TH);
  };
  let mejor = null;
  const inicios = inicio ? [[Math.log(inicio.lambda0), Math.log(inicio.theta)]] : [-2, 0, 2].flatMap((l0) => [-4, -2, 0].map((th) => [l0, th]));
  for (const x0 of inicios) { const r = nelderMead(nll, x0, { iter: inicio ? 150 : 600 }); if (!mejor || r.v < mejor.v) mejor = r; }
  const l0 = Math.exp(mejor.x[0]), th = Math.exp(mejor.x[1]);
  const mu = (t) => ln(l0 * th * t + 1) / th;
  const lambda = (t) => l0 / (l0 * th * t + 1);
  return { nombre: 'Musa-Okumoto', parametros: { lambda0: l0, theta: th }, mu, lambda, ll: -mejor.v, aic: 4 + 2 * mejor.v, residuales: Infinity };
}

/** Fallas esperadas en el intervalo (T, T+τ] y confiabilidad R(τ | T) = e^(−[μ(T+τ) − μ(T)]). */
const prediccion = (m, T, tau) => ({ fallas: m.mu(T + tau) - m.mu(T), confiabilidad: Math.exp(-(m.mu(T + tau) - m.mu(T))), intensidad: m.lambda(T) });

module.exports = { goelOkumoto, musaOkumoto, prediccion, nelderMead };
