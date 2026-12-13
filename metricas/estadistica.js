'use strict';
/** Funciones estadísticas usadas en métricas, comparación de enfoques y modelo de confiabilidad (con jStat). */
const { jStat } = require('jstat');

const suma = (a) => a.reduce((x, y) => x + y, 0);
const media = (a) => (a.length ? suma(a) / a.length : 0);
const varianza = (a) => (a.length > 1 ? suma(a.map((x) => (x - media(a)) ** 2)) / (a.length - 1) : 0);
const desv = (a) => Math.sqrt(varianza(a));
const cv = (a) => (media(a) ? desv(a) / media(a) : 0);
function percentil(a, p) {
  const o = [...a].sort((x, y) => x - y);
  const k = (o.length - 1) * (p / 100), f = Math.floor(k);
  return o.length ? o[f] + (o[Math.min(f + 1, o.length - 1)] - o[f]) * (k - f) : 0;
}
function rangos(a) {
  const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const r = new Array(a.length);
  for (let i = 0; i < o.length;) {
    let j = i;
    while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++;
    for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}
function pearson(x, y) {
  const mx = media(x), my = media(y);
  const sxy = suma(x.map((v, i) => (v - mx) * (y[i] - my)));
  const den = Math.sqrt(suma(x.map((v) => (v - mx) ** 2)) * suma(y.map((v) => (v - my) ** 2)));
  const r = den ? sxy / den : 0, n = x.length;
  const t = r * Math.sqrt((n - 2) / Math.max(1e-12, 1 - r * r));
  return { r, n, p: Math.min(1, 2 * (1 - jStat.studentt.cdf(Math.abs(t), n - 2))) };
}
const spearman = (x, y) => pearson(rangos(x), rangos(y));
function regresionLineal(x, y) {
  const mx = media(x), my = media(y);
  const b = suma(x.map((v, i) => (v - mx) * (y[i] - my))) / suma(x.map((v) => (v - mx) ** 2));
  const a = my - b * mx;
  const ssr = suma(y.map((v, i) => (v - (a + b * x[i])) ** 2)), sst = suma(y.map((v) => (v - my) ** 2));
  return { pendiente: b, intercepto: a, r2: 1 - ssr / sst };
}
/** ANOVA de un factor. */
function anova(grupos) {
  const todos = grupos.flat(), mg = media(todos), k = grupos.length, n = todos.length;
  const ssb = suma(grupos.map((g) => g.length * (media(g) - mg) ** 2));
  const ssw = suma(grupos.map((g) => suma(g.map((v) => (v - media(g)) ** 2))));
  const F = (ssb / (k - 1)) / (ssw / (n - k));
  return { F, gl1: k - 1, gl2: n - k, p: 1 - jStat.centralF.cdf(F, k - 1, n - k), eta2: ssb / (ssb + ssw) };
}
/** Kruskal-Wallis (no paramétrico), con corrección por empates. */
function kruskal(grupos) {
  const todos = grupos.flat(), n = todos.length, r = rangos(todos);
  let i = 0, H = 0;
  for (const g of grupos) { const rg = r.slice(i, i + g.length); i += g.length; H += suma(rg) ** 2 / g.length; }
  H = (12 / (n * (n + 1))) * H - 3 * (n + 1);
  const empates = Object.values(todos.reduce((m, v) => ((m[v] = (m[v] || 0) + 1), m), {}));
  const c = 1 - suma(empates.map((t) => t ** 3 - t)) / (n ** 3 - n);
  H = c ? H / c : 0;
  return { H, gl: grupos.length - 1, p: 1 - jStat.chisquare.cdf(H, grupos.length - 1) };
}
/** Prueba de Levene (variante de Brown-Forsythe, con medianas) para igualdad de varianzas. */
function levene(grupos) {
  const desvios = grupos.map((g) => { const md = percentil(g, 50); return g.map((v) => Math.abs(v - md)); });
  return anova(desvios);
}
/** t de Welch para dos muestras independientes. */
function welch(a, b) {
  const va = varianza(a) / a.length, vb = varianza(b) / b.length;
  const t = (media(a) - media(b)) / Math.sqrt(va + vb);
  const gl = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1));
  return { t, gl, p: 2 * (1 - jStat.studentt.cdf(Math.abs(t), gl)), d: (media(a) - media(b)) / Math.sqrt((varianza(a) + varianza(b)) / 2) };
}
/** Chi-cuadrado de independencia sobre una tabla de contingencia. */
function chiCuadrado(tabla) {
  const filas = tabla.map(suma), cols = tabla[0].map((_, j) => suma(tabla.map((f) => f[j]))), n = suma(filas);
  let x2 = 0;
  tabla.forEach((f, i) => f.forEach((o, j) => { const e = (filas[i] * cols[j]) / n; if (e) x2 += (o - e) ** 2 / e; }));
  const gl = (tabla.length - 1) * (cols.length - 1);
  return { x2, gl, p: 1 - jStat.chisquare.cdf(x2, gl) };
}

module.exports = { suma, media, varianza, desv, cv, percentil, rangos, pearson, spearman, regresionLineal, anova, kruskal, levene, welch, chiCuadrado };
