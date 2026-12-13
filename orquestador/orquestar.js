#!/usr/bin/env node
'use strict';
/**
 * Orquestación de pruebas combinatorias:
 *  1. Genera los casos t-wise con IPOG (con restricciones).
 *  2. Los prioriza por riesgo (probabilidad × impacto) y por la probabilidad de falla que predice el modelo.
 *  3. Ejecuta los casos en cada versión, guarda el historial y vuelve a entrenar el modelo (aprendizaje continuo).
 *  4. Mide la eficacia de cada orden con APFD (Average Percentage of Faults Detected).
 * Uso: node orquestador/orquestar.js [--t 2]
 */
const fs = require('fs');
const path = require('path');
const { PARAMETROS, valido, riesgo } = require('./modelo');
const { ipog, cobertura } = require('./ipog');
const { VERSIONES, ejecutarEnVersion, fallasReveladas } = require('./versiones');
const { ModeloFallas } = require('./aprendizaje');
const { calcularTotal } = require('../src/tarifas');
const est = require('../metricas/estadistica');

const args = process.argv.slice(2);
const T = Number(args[args.indexOf('--t') + 1]) || 2;
const DIR_HIST = path.join(__dirname, 'historial');
const RESULTADOS = path.join(__dirname, '..', 'resultados');

function azar(semilla) { let s = semilla >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
const barajar = (lista, r) => { const a = [...lista]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** APFD = 1 - (suma de posiciones en que se detecta cada falla) / (n·m) + 1/(2n). */
function apfd(orden, version) {
  const n = orden.length;
  const primera = {};
  orden.forEach((c, i) => fallasReveladas(version, c).forEach((f) => { if (!(f in primera)) primera[f] = i + 1; }));
  const m = Object.keys(primera).length;
  if (!m) return { apfd: null, detectadas: 0, primeraMitad: 0 };
  const suma = Object.values(primera).reduce((a, b) => a + b, 0);
  return { apfd: 1 - suma / (n * m) + 1 / (2 * n), detectadas: m,
    alCuarto: Object.values(primera).filter((p) => p <= Math.ceil(n / 4)).length };
}

function ejecutarCaso(version, caso) {
  const esperado = calcularTotal(caso);
  try {
    const obtenido = ejecutarEnVersion(version, caso);
    return { fallo: Math.abs(obtenido - esperado) > 1e-9, obtenido, esperado };
  } catch (e) {
    return { fallo: true, obtenido: `error: ${e.message}`, esperado };
  }
}

function main() {
  fs.mkdirSync(DIR_HIST, { recursive: true });
  const casos = ipog(PARAMETROS, valido, T);
  const cob = cobertura(casos, PARAMETROS, valido, T);
  const casos3 = ipog(PARAMETROS, valido, 3);
  console.log(`IPOG t=${T}: ${casos.length} casos, ${cob.cubiertas}/${cob.total} tuplas cubiertas (${cob.porcentaje.toFixed(1)} %), todos válidos: ${cob.todosValidos}`);
  const historial = [];
  const modelo = new ModeloFallas();
  const filas = [];
  const r = azar(2026);
  for (const version of VERSIONES) {
    const alfa = Math.max(0.2, 1 - historial.length / 150); // peso del riesgo experto; baja con más historial
    const ordenes = {
      generado: casos,
      riesgo: [...casos].sort((a, b) => riesgo(b) - riesgo(a)),
      aprendido: historial.length ? [...casos].sort((a, b) => modelo.puntaje(b) - modelo.puntaje(a)) : null,
      combinado: [...casos].sort((a, b) => (alfa * riesgo(b) + (1 - alfa) * (historial.length ? modelo.puntaje(b) : 0)) -
        (alfa * riesgo(a) + (1 - alfa) * (historial.length ? modelo.puntaje(a) : 0))),
    };
    const aleatorios = Array.from({ length: 200 }, () => apfd(barajar(casos, r), version).apfd);
    const fila = { version: version.version, fallasSembradas: version.fallas.length, alfa,
      aleatorio: est.media(aleatorios.filter((x) => x !== null)),
      ...Object.fromEntries(Object.entries(ordenes).map(([k, o]) => [k, o ? apfd(o, version) : null])),
      detectadasT3: new Set(casos3.flatMap((c) => fallasReveladas(version, c))).size,
      noDetectadas: version.fallas.filter((f) => !casos.some((c) => f.cuando(c))).map((f) => f.descripcion) };
    // Ejecución real de los casos en la versión y registro en el historial
    const ejecuciones = casos.map((c) => ({ version: version.version, caso: c, ...ejecutarCaso(version, c) }));
    fs.appendFileSync(path.join(DIR_HIST, 'ejecuciones.jsonl'), ejecuciones.map((e) => JSON.stringify(e)).join('\n') + '\n');
    fila.fallidos = ejecuciones.filter((e) => e.fallo).length;
    historial.push(...ejecuciones);
    modelo.entrenar(historial);
    filas.push(fila);
    const f = (x) => (x && x.apfd !== null ? x.apfd.toFixed(3) : '  -  ');
    console.log(`${version.version}: fallas ${fila.generado.detectadas}/${version.fallas.length} (t=3: ${fila.detectadasT3}) | APFD generado ${f(fila.generado)} aleatorio ${fila.aleatorio.toFixed(3)} riesgo ${f(fila.riesgo)} aprendido ${f(fila.aprendido)} combinado ${f(fila.combinado)}`);
  }
  fs.writeFileSync(path.join(DIR_HIST, 'modelo.json'), JSON.stringify(modelo, null, 2));
  // Priorización sugerida para la siguiente versión con el modelo ya entrenado
  const siguiente = [...casos].map((c) => ({ ...c, riesgo: riesgo(c), probFalla: modelo.puntaje(c) }))
    .sort((a, b) => (0.2 * b.riesgo + 0.8 * b.probFalla) - (0.2 * a.riesgo + 0.8 * a.probFalla));
  const cab = [...Object.keys(PARAMETROS), 'riesgo', 'probFalla'];
  fs.writeFileSync(path.join(__dirname, 'casos_priorizados.csv'), '﻿' + [['Prioridad', ...cab].join(';'),
    ...siguiente.map((c, i) => [i + 1, ...cab.map((k) => (typeof c[k] === 'number' && k !== 'boletos' ? c[k].toFixed(3) : c[k]))].join(';'))].join('\r\n'));
  const media = (k) => est.media(filas.filter((x) => x[k] && x[k].apfd !== null).map((x) => (k === 'aleatorio' ? x[k] : x[k].apfd)));
  const resumen = { t: T, casos: casos.length, cobertura: cob, casosT3: casos3.length, casosPICT: 36, validas: 1965,
    apfdMedio: { generado: media('generado'), aleatorio: est.media(filas.map((x) => x.aleatorio)), riesgo: media('riesgo'),
      aprendido: est.media(filas.slice(1).map((x) => x.aprendido.apfd)), combinado: media('combinado') },
    factoresAprendidos: modelo.principales(10), versiones: filas, casosSiguiente: siguiente.slice(0, 10) };
  fs.mkdirSync(RESULTADOS, { recursive: true });
  fs.writeFileSync(path.join(RESULTADOS, 'orquestacion.json'), JSON.stringify(resumen, null, 2));
  console.log('APFD medio:', Object.entries(resumen.apfdMedio).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(', '));
  console.log('Factores con más peso:', resumen.factoresAprendidos.slice(0, 5).map((f) => f.factor).join(' | '));
}

if (require.main === module) {
  fs.rmSync(path.join(DIR_HIST, 'ejecuciones.jsonl'), { force: true });
  main();
}
module.exports = { apfd };
