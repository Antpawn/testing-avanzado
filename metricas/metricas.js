#!/usr/bin/env node
'use strict';
/**
 * Sistema de métricas avanzadas de calidad.
 *  1. Complejidad ciclomática de cada prueba (McCabe sobre el cuerpo del `it`, análisis con acorn).
 *  2. Detección de pruebas inestables (flaky): N ejecuciones con orden aleatorio y semillas distintas.
 *  3. Análisis del tiempo de ejecución: media, desviación, coeficiente de variación, p95 y valores atípicos.
 *  4. Relación cobertura–defectos: subconjuntos de pruebas, cobertura de mutantes vs. mutantes eliminados (Stryker).
 * Uso: node metricas/metricas.js [--ejecuciones 30]
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const acorn = require('acorn');
const walk = require('acorn-walk');
const est = require('./estadistica');

const RAIZ = path.join(__dirname, '..');
const args = process.argv.slice(2);
const N = Number(args[args.indexOf('--ejecuciones') + 1]) || 30;
const SALIDA = path.join(RAIZ, 'resultados');

// ---------- 1. Complejidad ciclomática por prueba ----------
function complejidad(nodo) {
  let cc = 1, expects = 0;
  walk.full(nodo, (n) => {
    if (['IfStatement', 'ConditionalExpression', 'ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement', 'CatchClause'].includes(n.type)) cc++;
    if (n.type === 'SwitchCase' && n.test) cc++;
    if (n.type === 'LogicalExpression' && ['&&', '||', '??'].includes(n.operator)) cc++;
    if (n.type === 'CallExpression' && ['expect', 'expectAsync'].includes(n.callee.name)) expects++;
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'fc' && n.callee.property.name === 'assert') expects++;
  });
  return { cc, expects };
}
function complejidadPruebas(archivo) {
  const codigo = fs.readFileSync(archivo, 'utf8');
  const ast = acorn.parse(codigo, { ecmaVersion: 'latest', locations: true });
  const salida = [];
  const titulo = (n) => (n.type === 'Literal' ? n.value : n.type === 'TemplateLiteral' ? n.quasis.map((q) => q.value.cooked).join('…') : '?');
  walk.recursive(ast, [], {
    CallExpression(n, ruta, c) {
      const nombre = n.callee.name;
      if (nombre === 'describe' && n.arguments[1]) return c(n.arguments[1].body, [...ruta, titulo(n.arguments[0])]);
      if (nombre === 'it' && n.arguments[1]) {
        const fn = n.arguments[1];
        const { cc, expects } = complejidad(fn.body);
        salida.push({ id: [...ruta, titulo(n.arguments[0])].join(' '), archivo: path.relative(RAIZ, archivo), cc, expects,
          lineas: fn.loc.end.line - fn.loc.start.line + 1 });
        return undefined;
      }
      return walk.base.CallExpression(n, ruta, c);
    },
  });
  return salida;
}

// ---------- 2 y 3. Ejecuciones repetidas: inestabilidad y tiempos ----------
function ejecutarRepetido() {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ejec-'));
  const corridas = [];
  for (let s = 1; s <= N; s++) {
    const f = path.join(dir, `${s}.json`);
    spawnSync(process.execPath, [path.join(__dirname, 'una_ejecucion.js'), String(s * 7919), f, 'si'], { cwd: RAIZ, stdio: 'ignore' });
    corridas.push(JSON.parse(fs.readFileSync(f, 'utf8')));
    process.stdout.write(`\r  ejecución ${s}/${N}`);
  }
  process.stdout.write('\n');
  return corridas;
}

function analizarInestabilidad(corridas) {
  const porPrueba = {};
  for (const c of corridas) {
    const posicion = Object.fromEntries(c.pruebas.map((p) => [p.id, p.orden]));
    for (const p of c.pruebas) {
      (porPrueba[p.id] ||= { id: p.id, archivo: p.archivo, estados: [], tiempos: [], errores: [], posiciones: [] });
      porPrueba[p.id].estados.push(p.estado === 'passed');
      porPrueba[p.id].tiempos.push(p.duracionMs);
      if (p.error) porPrueba[p.id].errores.push(p.error);
      porPrueba[p.id].posiciones.push(posicion);
    }
  }
  return Object.values(porPrueba).map((p) => {
    const aprobadas = p.estados.filter(Boolean).length;
    const cambios = p.estados.slice(1).filter((e, i) => e !== p.estados[i]).length;
    const inestable = aprobadas > 0 && aprobadas < p.estados.length;
    let causa = null;
    if (inestable) {
      // ¿Las fallas se explican por el orden relativo con otra prueba?
      const otros = Object.keys(p.posiciones[0]).filter((o) => o !== p.id);
      const explicaOrden = otros.find((o) => p.estados.every((ok, i) => ok === (p.posiciones[i][o] < p.posiciones[i][p.id])));
      if (explicaOrden) causa = `dependencia de orden: solo aprueba si antes se ejecuta "${explicaOrden}"`;
      else if (p.errores.some((e) => /less than|tiempo|timeout/i.test(e))) causa = 'temporización: el resultado depende del tiempo de ejecución';
      else causa = 'no determinismo (azar o datos variables)';
    }
    const t = p.tiempos;
    return { id: p.id, archivo: p.archivo, ejecuciones: p.estados.length, tasaAprobacion: aprobadas / p.estados.length, cambios,
      indiceInestabilidad: cambios / Math.max(1, p.estados.length - 1), inestable, causa,
      tiempo: { media: est.media(t), desv: est.desv(t), cv: est.cv(t), p95: est.percentil(t, 95), max: Math.max(...t) } };
  });
}

// ---------- 4. Relación cobertura–defectos ----------
function coberturaDefectos(stryker, pruebasPorArchivo) {
  const mutantes = Object.values(stryker.files).flatMap((f) => f.mutants).filter((m) => !['CompileError', 'RuntimeError', 'Ignored'].includes(m.status));
  const nombres = Object.fromEntries(Object.values(stryker.testFiles).flatMap((f) => f.tests).map((t) => [t.id, t.name]));
  const ids = Object.keys(nombres);
  const detectado = (m, conj) => m.status === 'Timeout' ? (m.coveredBy || []).some((t) => conj.has(t)) : (m.killedBy || []).some((t) => conj.has(t));
  const medir = (conj) => ({
    cobertura: mutantes.filter((m) => (m.coveredBy || []).some((t) => conj.has(t))).length / mutantes.length,
    deteccion: mutantes.filter((m) => detectado(m, conj)).length / mutantes.length,
  });
  // Muestras aleatorias de subconjuntos (semilla fija para reproducibilidad)
  let s = 12345;
  const azar = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const muestras = [];
  for (let k = 0; k < 400; k++) {
    const tam = 1 + Math.floor(azar() * ids.length);
    const conj = new Set([...ids].sort(() => azar() - 0.5).slice(0, tam));
    muestras.push({ tamano: tam, ...medir(conj) });
  }
  const x = muestras.map((m) => m.cobertura), y = muestras.map((m) => m.deteccion);
  const pearson = est.pearson(x, y), spearman = est.spearman(x, y);
  const regresion = est.regresionLineal(x, y);
  // Por archivo de pruebas: cobertura de sentencias/ramas (nyc) frente a puntaje de mutación
  const porArchivo = Object.entries(pruebasPorArchivo).map(([archivo, nombresArchivo]) => {
    const conj = new Set(ids.filter((id) => nombresArchivo.has(nombres[id])));
    const nyc = coberturaNyc(archivo);
    return { archivo, pruebas: conj.size, ...medir(conj), sentencias: nyc.statements.pct, ramas: nyc.branches.pct };
  });
  return { totalMutantes: mutantes.length, muestras, pearson, spearman, regresion, porArchivo };
}
function coberturaNyc(archivo) {
  const dir = path.join(require('os').tmpdir(), 'cov-' + path.basename(archivo));
  spawnSync(process.execPath, [path.join(RAIZ, 'node_modules/nyc/bin/nyc.js'), '--all', '--include=src/**', '--reporter=json-summary', `--report-dir=${dir}`,
    '--temp-dir', dir + '-tmp', path.join(RAIZ, 'node_modules/jasmine/bin/jasmine.js'), archivo], { cwd: RAIZ, stdio: 'ignore' });
  return JSON.parse(fs.readFileSync(path.join(dir, 'coverage-summary.json'), 'utf8')).total;
}

// ---------- Principal ----------
function main() {
  console.log('Métricas avanzadas de calidad');
  const archivos = fs.readdirSync(path.join(RAIZ, 'spec')).filter((f) => f.endsWith('.spec.js')).map((f) => path.join(RAIZ, 'spec', f));
  const complejidades = [...archivos, path.join(RAIZ, 'spec_demo/inestables.spec.js')].flatMap(complejidadPruebas);
  console.log(`  complejidad calculada para ${complejidades.length} pruebas`);
  const corridas = ejecutarRepetido();
  const inestabilidad = analizarInestabilidad(corridas);
  const porPrueba = inestabilidad.map((p) => ({ ...p, ...(complejidades.find((c) => c.id === p.id) || { cc: null, expects: null, lineas: null }) }));
  const totales = corridas.map((c) => c.pruebas.filter((p) => !p.archivo.startsWith('spec_demo')).reduce((a, p) => a + p.duracionMs, 0));
  const mediasT = porPrueba.map((p) => p.tiempo.media);
  const umbral = est.media(mediasT) + 3 * est.desv(mediasT);

  const stryker = JSON.parse(fs.readFileSync(path.join(SALIDA, 'mutacion/mutacion.json'), 'utf8'));
  const pruebasPorArchivo = {};
  for (const p of porPrueba.filter((x) => !x.archivo.startsWith('spec_demo'))) {
    if (!pruebasPorArchivo[p.archivo]) pruebasPorArchivo[p.archivo] = new Set();
    pruebasPorArchivo[p.archivo].add(p.id);
  }
  const cd = coberturaDefectos(stryker, pruebasPorArchivo);
  const ccOficial = porPrueba.filter((p) => !p.archivo.startsWith('spec_demo') && p.cc);

  const resumen = {
    fecha: new Date().toISOString(), ejecuciones: N, pruebas: porPrueba.length,
    complejidad: { media: est.media(ccOficial.map((p) => p.cc)), max: Math.max(...ccOficial.map((p) => p.cc)),
      distribucion: [1, 2, 3, 4, 5].map((k) => ({ cc: k === 5 ? '5+' : String(k), n: ccOficial.filter((p) => (k === 5 ? p.cc >= 5 : p.cc === k)).length })),
      correlacionTiempo: est.spearman(ccOficial.map((p) => p.cc), ccOficial.map((p) => p.tiempo.media)) },
    inestables: porPrueba.filter((p) => p.inestable).map(({ id, tasaAprobacion, indiceInestabilidad, causa }) => ({ id, tasaAprobacion, indiceInestabilidad, causa })),
    tiempos: { suiteMedia: est.media(totales), suiteDesv: est.desv(totales), suiteP95: est.percentil(totales, 95), umbralAtipico: umbral,
      atipicas: porPrueba.filter((p) => p.tiempo.media > umbral).map((p) => ({ id: p.id, media: p.tiempo.media })),
      lentas: [...porPrueba].sort((a, b) => b.tiempo.media - a.tiempo.media).slice(0, 8).map((p) => ({ id: p.id, media: p.tiempo.media, p95: p.tiempo.p95, cv: p.tiempo.cv })) },
    coberturaDefectos: { pearson: cd.pearson, spearman: cd.spearman, regresion: cd.regresion, porArchivo: cd.porArchivo, totalMutantes: cd.totalMutantes },
  };
  fs.writeFileSync(path.join(SALIDA, 'metricas.json'), JSON.stringify({ resumen, porPrueba, muestrasCobertura: cd.muestras }, null, 2));
  console.log(`  pruebas inestables: ${resumen.inestables.map((p) => `${p.id} (${(p.tasaAprobacion * 100).toFixed(0)} % aprobada)`).join('; ') || 'ninguna'}`);
  console.log(`  tiempo de la suite: ${resumen.tiempos.suiteMedia.toFixed(1)} ms de media, p95 ${resumen.tiempos.suiteP95.toFixed(1)} ms`);
  console.log(`  cobertura vs. defectos: r de Pearson = ${cd.pearson.r.toFixed(3)} (p = ${cd.pearson.p.toExponential(2)}), rho de Spearman = ${cd.spearman.r.toFixed(3)}`);
  console.log('  resultados en resultados/metricas.json');
}
main();
