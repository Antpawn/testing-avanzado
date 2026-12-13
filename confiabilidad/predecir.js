#!/usr/bin/env node
'use strict';
/**
 * Modelo predictivo de confiabilidad personalizado (integrado por módulo).
 *  1. Datos históricos: instantes de falla de la campaña de inyección de fallas (20 réplicas con semillas distintas).
 *  2. Métricas de complejidad: complejidad ciclomática y líneas de cada módulo → estimación previa de fallas
 *     (enfoque de predicción temprana al estilo Frestimate: densidad de fallas por unidad de complejidad).
 *  3. Patrones de uso: perfil operacional de las entradas y número de usos de cada módulo por venta.
 *  4. Enfoques combinados: logarítmico (Musa-Okumoto) + estocástico (Goel-Okumoto NHPP y Monte Carlo).
 *     La predicción integrada pondera cada modelo según su error de validación (últimas fallas reservadas).
 * Uso: node confiabilidad/predecir.js [--replicas 20]
 */
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const walk = require('acorn-walk');
const { generarHistorial } = require('./campana');
const { goelOkumoto, musaOkumoto, prediccion } = require('./modelos');
const est = require('../metricas/estadistica');

const RAIZ = path.join(__dirname, '..');
const args = process.argv.slice(2);
const REPLICAS = Number(args[args.indexOf('--replicas') + 1]) || 20;
const T = 2000; // ejecuciones de la campaña por módulo
const HORIZONTE = 2000; // ejecuciones futuras a predecir
/** Usos de cada módulo por cada venta (patrón de uso medido en el código: reservas llama a busqueda una vez por asiento). */
const USOS_POR_VENTA = { venta: 1, tarifas: 1, reservas: 1, pagos: 0.85, busqueda: 30 };

function complejidadModulo(archivo) {
  const codigo = fs.readFileSync(archivo, 'utf8');
  const ast = acorn.parse(codigo, { ecmaVersion: 'latest' });
  let cc = 0, funciones = 0;
  walk.full(ast, (n) => {
    if (/Function/.test(n.type)) { funciones++; cc++; }
    if (['IfStatement', 'ConditionalExpression', 'ForStatement', 'ForOfStatement', 'ForInStatement', 'WhileStatement', 'DoWhileStatement', 'CatchClause'].includes(n.type)) cc++;
    if (n.type === 'SwitchCase' && n.test) cc++;
    if (n.type === 'LogicalExpression' && ['&&', '||', '??'].includes(n.operator)) cc++;
  });
  const loc = codigo.split('\n').filter((l) => l.trim() && !/^\s*(\/\/|\*|\/\*)/.test(l)).length;
  return { cc, funciones, loc };
}

async function main() {
  console.log(`Modelo predictivo de confiabilidad (${REPLICAS} réplicas de la campaña, ${T} ejecuciones por módulo)`);
  const informe = path.join(RAIZ, 'resultados/mutacion/mutacion.json');
  const replicas = [];
  for (let k = 1; k <= REPLICAS; k++) {
    replicas.push(await generarHistorial(informe, { ejecuciones: T, semilla: k }));
    process.stdout.write(`\r  campaña ${k}/${REPLICAS}`);
  }
  process.stdout.write('\n');
  fs.mkdirSync(path.join(__dirname, 'datos'), { recursive: true });
  const modulos = Object.keys(replicas[0]);
  // Historial (réplica 1) en formato de entrada de herramientas SRGM: instante de cada falla
  for (const m of modulos) {
    fs.writeFileSync(path.join(__dirname, 'datos', `${m}_fallas.csv`), 'falla;instante_ejecucion\n' + replicas[0][m].instantes.map((x, i) => `${i + 1};${x.t}`).join('\n') + '\n');
  }
  const metricas = Object.fromEntries(modulos.map((m) => [m, complejidadModulo(path.join(RAIZ, 'src', `${m}.js`))]));

  // Estimación previa por complejidad (dejando fuera el módulo evaluado para no usar sus propios datos)
  const observadas = Object.fromEntries(modulos.map((m) => [m, replicas[0][m].fallasLatentes])); // fallas detectables conocidas
  const previa = Object.fromEntries(modulos.map((m) => {
    const otros = modulos.filter((o) => o !== m);
    const densidad = est.suma(otros.map((o) => observadas[o])) / est.suma(otros.map((o) => metricas[o].cc));
    return [m, { densidad, fallasEsperadas: densidad * metricas[m].cc }];
  }));

  const resultado = {};
  const R = replicas.length, T0 = 100;
  const poisson = (mu, r) => { let k = 0, p = Math.exp(-mu), F = p; const u = r(); while (u > F && k < 1000) { k++; p *= mu / k; F += p; } return k; };
  let semilla = 99;
  const azar = () => { semilla = (semilla * 1664525 + 1013904223) >>> 0; return semilla / 2 ** 32; };
  for (const m of modulos) {
    const porRep = replicas.map((r) => r[m].instantes.map((x) => x.t));
    const todos = porRep.flat();
    const nMedio = todos.length / R;
    const go = goelOkumoto(todos, T, R), mo = musaOkumoto(todos, T, R);
    // Validación temporal: ajuste con lo observado hasta T0 y predicción de las fallas entre T0 y T
    const hastaT0 = todos.filter((t) => t <= T0);
    const realesDespues = (todos.length - hastaT0.length) / R;
    const goV = goelOkumoto(hastaT0, T0, R), moV = musaOkumoto(hastaT0, T0, R);
    const restantesPrevia = (n0) => Math.max(0, previa[m].fallasEsperadas - n0);
    const predV = {
      go: goV ? goV.mu(T) - goV.mu(T0) : 0,
      mo: moV.mu(T) - moV.mu(T0),
      previa: restantesPrevia(hastaT0.length / R) * (goV ? 1 - Math.exp(-goV.parametros.b * (T - T0)) : 0.5),
    };
    const errorV = Object.fromEntries(Object.entries(predV).map(([k, p]) => [k, Math.abs(p - realesDespues) / Math.max(0.5, realesDespues)]));
    const pesos = Object.fromEntries(Object.entries(errorV).map(([k, e]) => [k, 1 / (e + 0.1)]));
    const sp = est.suma(Object.values(pesos));
    Object.keys(pesos).forEach((k) => { pesos[k] /= sp; });
    /** Fallas esperadas en las próximas τ ejecuciones según cada modelo y su combinación ponderada. */
    const integrar = (g, o, n, tau = HORIZONTE) => {
      const fGo = g ? prediccion(g, T, tau).fallas : 0, fMo = prediccion(o, T, tau).fallas;
      const fPrev = restantesPrevia(n) * (g ? 1 - Math.exp(-g.parametros.b * tau) : 0.5);
      const fallas = pesos.go * fGo + pesos.mo * fMo + pesos.previa * fPrev;
      return { fallas, intensidad: fallas / tau, modelos: { go: fGo, mo: fMo, previa: fPrev } };
    };
    const central = integrar(go, mo, nMedio);
    // Monte Carlo: remuestreo de los ciclos históricos (bootstrap) + ruido de Poisson del proceso de fallas
    const simul = [];
    for (let k = 0; k < 200; k++) {
      const muestra = Array.from({ length: R }, () => porRep[Math.floor(azar() * R)]);
      const t = muestra.flat();
      const g = goelOkumoto(t, T, R), o = musaOkumoto(t, T, R, mo.parametros);
      const x = integrar(g, o, t.length / R);
      simul.push({ fallas: poisson(x.fallas, azar), intensidad: x.intensidad });
    }
    const grilla = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000];
    resultado[m] = {
      metricas: metricas[m], fallasDetectables: replicas[0][m].fallasLatentes, fallasObservadasMedia: nMedio,
      perfilDeUso: { groseras: replicas[0][m].groseras, sutiles: replicas[0][m].sutiles, inactivas: replicas[0][m].inactivas },
      previaComplejidad: previa[m],
      goelOkumoto: go ? { a: go.parametros.a, b: go.parametros.b, aic: go.aic, residuales: go.residuales } : null,
      musaOkumoto: { ...mo.parametros, aic: mo.aic },
      validacion: { T0, realesDespues, prediccion: predV, errorRelativo: errorV }, pesos,
      prediccion: { horizonte: HORIZONTE, fallasEsperadas: central.fallas, porModelo: central.modelos,
        intervalo90: [est.percentil(simul.map((x) => x.fallas), 5), est.percentil(simul.map((x) => x.fallas), 95)],
        intensidad: central.intensidad, intensidadIntervalo90: [est.percentil(simul.map((x) => x.intensidad), 5), est.percentil(simul.map((x) => x.intensidad), 95)],
        mttfEjecuciones: 1 / central.intensidad, confiabilidad1000: Math.exp(-integrar(go, mo, nMedio, 1000).fallas),
        errorValidacionIntegrado: Math.abs(pesos.go * predV.go + pesos.mo * predV.mo + pesos.previa * predV.previa - realesDespues) / Math.max(0.5, realesDespues) },
      usosPorVenta: USOS_POR_VENTA[m],
      curva: grilla.map((t) => ({ t, observadas: todos.filter((x) => x <= t).length / R, goelOkumoto: go ? go.mu(t) : null, musaOkumoto: mo.mu(t) })),
    };
  }
  // Validación prospectiva: campañas más largas (T + horizonte) que incluyen también las fallas que no se activaron
  // en la muestra del perfil; se cuentan las fallas que realmente aparecen en el horizonte predicho.
  const futuras = Object.fromEntries(modulos.map((m) => [m, []]));
  for (let k = 101; k <= 105; k++) {
    const h = await generarHistorial(informe, { ejecuciones: T + HORIZONTE, semilla: k, incluirInactivas: true });
    for (const m of modulos) futuras[m].push(h[m].instantes.filter((x) => x.t > T).length);
  }
  for (const m of modulos) resultado[m].validacionProspectiva = { fallasReales: est.media(futuras[m]), predichas: resultado[m].prediccion.fallasEsperadas };
  // Integración por patrón de uso: confiabilidad de N ventas = exp(−N · Σ usos_i · λ_i)
  const tasaVenta = est.suma(modulos.map((m) => USOS_POR_VENTA[m] * resultado[m].prediccion.intensidad));
  const aporte = Object.fromEntries(modulos.map((m) => [m, (USOS_POR_VENTA[m] * resultado[m].prediccion.intensidad) / tasaVenta]));
  const sistema = { fallasPorVenta: tasaVenta, confiabilidad100Ventas: Math.exp(-100 * tasaVenta), confiabilidad1000Ventas: Math.exp(-1000 * tasaVenta),
    ventasEntreFallas: 1 / tasaVenta, aportePorModulo: aporte };
  const salida = { fecha: new Date().toISOString(), replicas: REPLICAS, ejecucionesPorModulo: T, horizonte: HORIZONTE, usosPorVenta: USOS_POR_VENTA, modulos: resultado, sistema };
  fs.writeFileSync(path.join(RAIZ, 'resultados/confiabilidad.json'), JSON.stringify(salida, null, 2));
  for (const m of modulos) {
    const r = resultado[m], v = r.validacion;
    console.log(`  ${m.padEnd(9)} CC ${String(r.metricas.cc).padStart(3)} | fallas ${r.fallasObservadasMedia.toFixed(1)}/${r.fallasDetectables} | validación (reales ${v.realesDespues.toFixed(2)}): GO ${v.prediccion.go.toFixed(2)} MO ${v.prediccion.mo.toFixed(2)} previa ${v.prediccion.previa.toFixed(2)} | pesos ${Object.values(r.pesos).map((x) => x.toFixed(2)).join('/')} | próximas ${HORIZONTE}: ${r.prediccion.fallasEsperadas.toFixed(2)} [${r.prediccion.intervalo90.join('–')}] | R(1000) ${r.prediccion.confiabilidad1000.toFixed(3)}`);
  }
  console.log('  Validación prospectiva (fallas reales en el horizonte vs. predichas):', modulos.map((m) => `${m} ${resultado[m].validacionProspectiva.fallasReales.toFixed(1)}/${resultado[m].prediccion.fallasEsperadas.toFixed(2)}`).join(', '));
  console.log(`  Sistema: ${sistema.ventasEntreFallas.toFixed(0)} ventas entre fallas, R(100 ventas) = ${sistema.confiabilidad100Ventas.toFixed(3)}`);
}
main();
