#!/usr/bin/env node
'use strict';
// Reúne los resultados de resultados/*.json en dashboard/datos.js para que el tablero funcione sin servidor.
const fs = require('fs');
const path = require('path');
const RES = path.join(__dirname, '..', 'resultados');
const leer = (f) => { try { return JSON.parse(fs.readFileSync(path.join(RES, f), 'utf8')); } catch { return null; } };
const mut = leer('mutacion/mutacion.json');
const mutacion = mut && Object.fromEntries(Object.entries(mut.files).map(([f, d]) => {
  const c = (s) => d.mutants.filter((m) => m.status === s).length;
  return [path.basename(f), { eliminados: c('Killed'), tiempoAgotado: c('Timeout'), sobrevivientes: c('Survived'), sinCobertura: c('NoCoverage') }];
}));
const mutIni = leer('mutacion_inicial.json');
const puntaje = (r) => { const ms = Object.values(r.files).flatMap((f) => f.mutants); const d = ms.filter((m) => ['Killed', 'Timeout'].includes(m.status)).length;
  return (100 * d) / ms.filter((m) => ['Killed', 'Timeout', 'Survived', 'NoCoverage'].includes(m.status)).length; };
const met = leer('metricas.json');
const datos = {
  generado: new Date().toISOString(),
  pipeline: leer('pipeline.json'),
  cobertura: (leer('cobertura/coverage-summary.json') || {}).total || null,
  mutacion, puntajeInicial: mutIni && puntaje(mutIni), puntajeFinal: mut && puntaje(mut),
  hibrido: (() => { const h = leer('hibrido.json'); return h && { total: h.resultados.length, generadas: h.resultados.filter((x) => x.meta && x.meta.generada).length, fallidas: h.resultados.filter((x) => x.estado === 'fallida').length }; })(),
  metricas: met && { resumen: met.resumen, porPrueba: met.porPrueba.map(({ id, archivo, cc, expects, tasaAprobacion, indiceInestabilidad, tiempo }) => ({ id, archivo, cc, expects, tasaAprobacion, indiceInestabilidad, media: tiempo.media, cv: tiempo.cv, p95: tiempo.p95 })),
    muestras: met.muestrasCobertura },
  orquestacion: leer('orquestacion.json'),
  comparacion: leer('comparacion.json'),
  confiabilidad: leer('confiabilidad.json'),
};
fs.writeFileSync(path.join(__dirname, 'datos.js'), `// Generado por dashboard/construir.js\nwindow.DATOS = ${JSON.stringify(datos)};\n`);
console.log('dashboard/datos.js actualizado');
