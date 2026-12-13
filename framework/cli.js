#!/usr/bin/env node
'use strict';
/**
 * Ejecutor de línea de comandos del framework híbrido.
 *   node framework/cli.js pruebas/hibrido [--semilla N] [--json resultados/hibrido.json] [--filtro texto]
 */
const fs = require('fs');
const path = require('path');
const hibrido = require('./hibrido');

const args = process.argv.slice(2);
const opcion = (n, def = null) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : def; };
const rutas = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const archivos = (rutas.length ? rutas : ['pruebas/hibrido']).flatMap((r) => fs.statSync(r).isDirectory()
  ? fs.readdirSync(r).filter((f) => f.endsWith('.prueba.js')).sort().map((f) => path.join(r, f)) : [r]);

(async () => {
  const semilla = opcion('--semilla') !== null ? Number(opcion('--semilla')) : null;
  const filtro = opcion('--filtro') ? new RegExp(opcion('--filtro'), 'i') : null;
  const todos = [];
  for (const archivo of archivos) {
    hibrido.reiniciar();
    require(path.resolve(archivo));
    todos.push(...await hibrido.ejecutar({ semilla, filtro, archivo }));
  }
  const color = { aprobada: '\x1b[32m✓', fallida: '\x1b[31m✗', omitida: '\x1b[33m-' };
  let archivoPrevio = '';
  for (const r of todos) {
    if (r.archivo !== archivoPrevio) { console.log(`\n\x1b[1m${r.archivo}\x1b[0m`); archivoPrevio = r.archivo; }
    if (r.estado !== 'aprobada' || !(r.meta && r.meta.generada)) {
      console.log(`  ${color[r.estado]} ${r.nombre}\x1b[0m \x1b[2m(${r.duracionMs.toFixed(2)} ms)\x1b[0m`);
      if (r.error) console.log(`      \x1b[31m${r.error}\x1b[0m`);
    }
  }
  const c = (e) => todos.filter((r) => r.estado === e).length;
  const generadas = todos.filter((r) => r.meta && r.meta.generada).length;
  console.log(`\n${todos.length} pruebas (${generadas} generadas por tipos, ocultas si aprueban): ` +
    `\x1b[32m${c('aprobada')} aprobadas\x1b[0m, \x1b[31m${c('fallida')} fallidas\x1b[0m, ${c('omitida')} omitidas`);
  const json = opcion('--json');
  if (json) {
    fs.mkdirSync(path.dirname(json), { recursive: true });
    fs.writeFileSync(json, JSON.stringify({ fecha: new Date().toISOString(), semilla, resultados: todos }, null, 2));
  }
  process.exitCode = c('fallida') ? 1 : 0;
})();
