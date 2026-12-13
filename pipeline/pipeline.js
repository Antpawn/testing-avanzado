#!/usr/bin/env node
'use strict';
/**
 * Pipeline de testing integral. Ejecuta las etapas en orden, aplica una "puerta de calidad" a cada una
 * y guarda el resumen en resultados/pipeline.json (lo usa el dashboard).
 *
 *  1. Análisis estático ......... ESLint + reglas SonarJS (y SonarQube si SONAR_HOST_URL está configurado)
 *  2. Unitarias + cobertura ..... Jasmine + Istanbul (nyc)
 *  3. Framework híbrido ......... espías, generación por tipos e integración automática
 *  4. Mutación .................. Stryker
 *  5. Combinatorias ............. IPOG (algoritmo de ACTS) con priorización por riesgo y aprendizaje
 *  6. Sin código ................ escenarios en lenguaje de negocio (enfoque TestCraft) sobre Chrome
 *  7. Métricas avanzadas ........ complejidad por prueba, pruebas inestables, tiempos, cobertura vs. defectos
 *  8. Confiabilidad ............. modelo predictivo integrado (enfoque SMERFS + Frestimate)
 *  9. Dashboard ................. genera los datos del tablero interactivo
 *
 * Uso: npm run pipeline            (todas las etapas)
 *      npm run pipeline -- --rapido (omite mutación y repite menos las métricas)
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const RES = path.join(RAIZ, 'resultados');
const RAPIDO = process.argv.includes('--rapido');
const bin = (paquete, archivo) => path.join(RAIZ, 'node_modules', paquete, archivo);
const leer = (f) => JSON.parse(fs.readFileSync(path.join(RES, f), 'utf8'));

function correr(args, env = {}) {
  const r = spawnSync(process.execPath, args, { cwd: RAIZ, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { codigo: r.status, salida: (r.stdout || '') + (r.stderr || '') };
}

const ETAPAS = [
  { nombre: 'Análisis estático', herramienta: 'ESLint + SonarJS', ejecutar() {
    const r = correr([bin('eslint', 'bin/eslint.js'), '.', '-f', 'json', '-o', path.join(RES, 'estatico.json')]);
    const datos = leer('estatico.json');
    const msgs = datos.flatMap((f) => f.messages.map((m) => ({ ...m, archivo: path.relative(RAIZ, f.filePath) })));
    const errores = msgs.filter((m) => m.severity === 2).length;
    const enSrc = msgs.filter((m) => m.archivo.startsWith('src'));
    let sonar = 'no configurado (opcional: ver docs/SonarQube.md)';
    const escaner = bin('sonarqube-scanner', 'bin/sonar-scanner.js');
    if (process.env.SONAR_HOST_URL && fs.existsSync(escaner)) sonar = correr([escaner]).codigo === 0 ? 'análisis enviado a SonarQube' : 'falló el envío a SonarQube';
    return { ok: errores === 0 && r.codigo !== 2, metricas: { errores, advertencias: msgs.length - errores, advertenciasEnProduccion: enSrc.length,
      reglas: [...new Set(enSrc.map((m) => m.ruleId))], sonarqube: sonar }, puerta: '0 errores' };
  } },
  { nombre: 'Unitarias + cobertura', herramienta: 'Jasmine + Istanbul (nyc)', ejecutar() {
    const r = correr([bin('nyc', 'bin/nyc.js'), '--all', '--include=src/**', '--reporter=json-summary', '--reporter=html', '--reporter=lcov', '--reporter=text-summary',
      `--report-dir=${path.join(RES, 'cobertura')}`, bin('jasmine', 'bin/jasmine.js')]);
    const t = leer('cobertura/coverage-summary.json').total;
    const linea = r.salida.split('\n').find((l) => l.includes(' specs, ')) || '';
    const m = linea ? [null, ...linea.split(', ').map((x) => Number.parseInt(x, 10))] : null;
    return { ok: r.codigo === 0 && t.lines.pct >= 90 && t.branches.pct >= 85, puerta: 'sin fallas, líneas ≥ 90 %, ramas ≥ 85 %',
      metricas: { pruebas: m ? Number(m[1]) : null, fallidas: m ? Number(m[2]) : null, lineas: t.lines.pct, ramas: t.branches.pct, funciones: t.functions.pct, sentencias: t.statements.pct } };
  } },
  { nombre: 'Framework híbrido', herramienta: 'Hibrido (propio)', ejecutar() {
    const r = correr([path.join(RAIZ, 'framework/cli.js'), 'pruebas/hibrido', '--json', path.join(RES, 'hibrido.json')]);
    const d = leer('hibrido.json').resultados;
    return { ok: r.codigo === 0, puerta: '0 pruebas fallidas', metricas: { pruebas: d.length, generadas: d.filter((x) => x.meta && x.meta.generada).length,
      fallidas: d.filter((x) => x.estado === 'fallida').length } };
  } },
  { nombre: 'Mutación', herramienta: 'Stryker', omitir: RAPIDO, ejecutar() {
    const r = correr([bin('@stryker-mutator/core', 'bin/stryker.js'), 'run']);
    const d = leer('mutacion/mutacion.json');
    const ms = Object.values(d.files).flatMap((f) => f.mutants);
    const cuenta = (s) => ms.filter((m) => m.status === s).length;
    const detectados = cuenta('Killed') + cuenta('Timeout'), validos = detectados + cuenta('Survived') + cuenta('NoCoverage');
    const puntaje = (100 * detectados) / validos;
    return { ok: r.codigo === 0 && puntaje >= 80, puerta: 'puntaje de mutación ≥ 80 %', metricas: { puntaje, eliminados: cuenta('Killed'), tiempoAgotado: cuenta('Timeout'),
      sobrevivientes: cuenta('Survived'), sinCobertura: cuenta('NoCoverage'), total: validos } };
  } },
  { nombre: 'Combinatorias', herramienta: 'IPOG (ACTS) + modelo predictivo', ejecutar() {
    const r = correr([path.join(RAIZ, 'orquestador/orquestar.js')]);
    const d = leer('orquestacion.json');
    return { ok: r.codigo === 0 && d.cobertura.porcentaje === 100 && d.cobertura.todosValidos, puerta: '100 % de pares válidos cubiertos',
      metricas: { casos: d.casos, cobertura: d.cobertura.porcentaje, apfdRiesgo: d.apfdMedio.riesgo, apfdAprendido: d.apfdMedio.aprendido, apfdAleatorio: d.apfdMedio.aleatorio } };
  } },
  { nombre: 'Sin código', herramienta: 'Ejecutor de escenarios (enfoque TestCraft)', ejecutar() {
    const r = correr([path.join(RAIZ, 'codeless/ejecutor.js'), '--json', path.join(RES, 'codeless.json')]);
    if (!fs.existsSync(path.join(RES, 'codeless.json')) || /SessionNotCreated|Unable to obtain|cannot find Chrome/i.test(r.salida)) {
      return { ok: null, puerta: 'requiere Google Chrome', metricas: { nota: 'Chrome no disponible: etapa omitida' } };
    }
    const d = leer('codeless.json');
    return { ok: d.every((x) => x.estado === 'aprobado'), puerta: 'todos los escenarios aprobados', metricas: { escenarios: d.length, aprobados: d.filter((x) => x.estado === 'aprobado').length } };
  } },
  { nombre: 'Métricas avanzadas', herramienta: 'metricas.js', ejecutar() {
    const r = correr([path.join(RAIZ, 'metricas/metricas.js'), '--ejecuciones', RAPIDO ? '10' : '30']);
    const d = leer('metricas.json').resumen;
    const reales = d.inestables.filter((x) => !x.id.startsWith('DEMO'));
    return { ok: r.codigo === 0 && reales.length === 0, puerta: '0 pruebas inestables fuera de la demostración',
      metricas: { inestablesDetectadas: d.inestables.length, inestablesReales: reales.length, ccMedia: d.complejidad.media, suiteMs: d.tiempos.suiteMedia,
        correlacionCoberturaDefectos: d.coberturaDefectos.pearson.r } };
  } },
  { nombre: 'Confiabilidad', herramienta: 'Modelo integrado (Goel-Okumoto + Musa-Okumoto + complejidad)', ejecutar() {
    const r = correr([path.join(RAIZ, 'confiabilidad/predecir.js'), '--replicas', RAPIDO ? '8' : '20']);
    const d = leer('confiabilidad.json');
    return { ok: r.codigo === 0 && d.sistema.confiabilidad100Ventas >= 0.5, puerta: 'R(100 ventas) ≥ 0,50',
      metricas: { confiabilidad100Ventas: d.sistema.confiabilidad100Ventas, ventasEntreFallas: d.sistema.ventasEntreFallas } };
  } },
  { nombre: 'Dashboard', herramienta: 'Chart.js', ejecutar() {
    const r = correr([path.join(RAIZ, 'dashboard/construir.js')]);
    return { ok: r.codigo === 0, puerta: 'datos generados', metricas: { archivo: 'dashboard/index.html' } };
  } },
];

function main() {
  fs.mkdirSync(RES, { recursive: true });
  console.log('\x1b[1mPipeline de testing integral\x1b[0m\n');
  const resumen = [];
  const inicio = Date.now();
  for (const [i, e] of ETAPAS.entries()) {
    process.stdout.write(`${String(i + 1).padStart(2)}. ${e.nombre.padEnd(24)}`);
    if (e.omitir) { resumen.push({ etapa: e.nombre, herramienta: e.herramienta, estado: 'omitida' }); console.log('\x1b[33momitida (--rapido)\x1b[0m'); continue; }
    const t0 = Date.now();
    let r;
    try { r = e.ejecutar(); } catch (err) { r = { ok: false, metricas: { error: err.message } }; }
    const estado = r.ok === null ? 'omitida' : r.ok ? 'aprobada' : 'fallida';
    const seg = (Date.now() - t0) / 1000;
    resumen.push({ etapa: e.nombre, herramienta: e.herramienta, estado, segundos: seg, puerta: r.puerta, metricas: r.metricas });
    const color = { aprobada: '\x1b[32m✓', fallida: '\x1b[31m✗', omitida: '\x1b[33m-' }[estado];
    const destacado = Object.entries(r.metricas || {}).slice(0, 4).map(([k, v]) => `${k}=${typeof v === 'number' ? +v.toFixed(3) : v}`).join(', ');
    console.log(`${color} ${estado}\x1b[0m (${seg.toFixed(1)} s)  \x1b[2m${destacado}\x1b[0m`);
  }
  const fallidas = resumen.filter((x) => x.estado === 'fallida').length;
  fs.writeFileSync(path.join(RES, 'pipeline.json'), JSON.stringify({ fecha: new Date().toISOString(), segundos: (Date.now() - inicio) / 1000, etapas: resumen }, null, 2));
  if (!ETAPAS.at(-1).omitir) correr([path.join(RAIZ, 'dashboard/construir.js')]); // incluye el resumen final del pipeline
  console.log(`\n${fallidas ? '\x1b[31mPipeline con etapas fallidas' : '\x1b[32mPipeline aprobado'}\x1b[0m en ${((Date.now() - inicio) / 1000).toFixed(1)} s. Abra dashboard/index.html para ver los resultados.`);
  process.exitCode = fallidas ? 1 : 0;
}
main();
