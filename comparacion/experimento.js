#!/usr/bin/env node
'use strict';
/**
 * Estudio comparativo: Jasmine (propia) vs. sin código (estilo TestCraft) vs. Selenium WebDriver.
 * Mide con los mismos 12 escenarios:
 *  - Detección de defectos: 12 defectos sembrados (6 de lógica, 6 de interfaz).
 *  - Tiempo de ejecución: 5 repeticiones por escenario sobre la versión sin defectos.
 *  - Mantenibilidad: escenarios rotos y localizadores a reparar tras el rediseño de la interfaz (v2).
 *  - Esfuerzo de desarrollo: tamaño de cada escenario (líneas o pasos) convertido a minutos con supuestos.
 *  - ROI a 6 meses con el modelo de costos de supuestos.json.
 * Y aplica pruebas de hipótesis (ANOVA, Kruskal-Wallis, Levene, Welch, chi-cuadrado) y correlaciones.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const acorn = require('acorn');
const walk = require('acorn-walk');
const est = require('../metricas/estadistica');
const { DEFECTOS } = require('../web/defectos');
const codeless = require('../codeless/ejecutor');

const RAIZ = path.join(__dirname, '..');
const S = JSON.parse(fs.readFileSync(path.join(__dirname, 'supuestos.json'), 'utf8'));
const ENFOQUES = ['jasmine', 'sinCodigo', 'selenium'];
const ESCENARIOS = require('./escenarios').map((e) => e.id);
const REPETICIONES = Number(process.env.REPETICIONES || 5);

function correrJasmine(spec, env, helper) {
  const salida = path.join(os.tmpdir(), `jr-${Date.now()}-${Math.random()}.json`);
  spawnSync(process.execPath, [path.join(__dirname, 'correr_jasmine.js'), spec, salida, ...(helper ? [helper] : [])],
    { cwd: RAIZ, env: { ...process.env, ...env }, stdio: 'ignore' });
  return JSON.parse(fs.readFileSync(salida, 'utf8'));
}
async function correr(enfoque, env) {
  if (enfoque === 'jasmine') return correrJasmine('comparacion/jasmine/escenarios.spec.js', env, 'comparacion/jasmine/defecto.helper.js');
  if (enfoque === 'selenium') return correrJasmine('selenium/escenarios.spec.js', env);
  const previo = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  try { return await codeless.ejecutar(); } finally {
    for (const [k, v] of Object.entries(previo)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}
const porId = (r) => Object.fromEntries(r.map((x) => [x.id, x]));

// ---------- Esfuerzo de autoría ----------
function lineasPorPrueba(archivo) {
  const codigo = fs.readFileSync(path.join(RAIZ, archivo), 'utf8');
  const ast = acorn.parse(codigo, { ecmaVersion: 'latest', locations: true });
  const r = {};
  walk.simple(ast, { CallExpression(n) {
    if (n.callee.name === 'it') r[n.arguments[0].value.slice(0, 3)] = n.loc.end.line - n.loc.start.line + 1;
  } });
  return r;
}
const lineasCodigo = (archivo) => fs.readFileSync(path.join(RAIZ, archivo), 'utf8').split('\n')
  .filter((l) => l.trim() && !l.trim().startsWith('//') && !l.trim().startsWith('*') && !l.trim().startsWith('/*')).length;
function esfuerzo() {
  const jas = lineasPorPrueba('comparacion/jasmine/escenarios.spec.js');
  const sel = lineasPorPrueba('selenium/escenarios.spec.js');
  const comunSel = lineasCodigo('selenium/pagina.js') + lineasCodigo('selenium/navegador.js') + 6; // + ganchos beforeAll/afterAll/beforeEach
  const objetos = Object.keys(JSON.parse(fs.readFileSync(path.join(RAIZ, 'codeless/objetos.json'), 'utf8'))).length;
  const filas = ESCENARIOS.map((id) => {
    const pasos = JSON.parse(fs.readFileSync(path.join(RAIZ, `codeless/escenarios/${id}.json`), 'utf8')).pasos.length;
    return { id, lineasJasmine: jas[id], lineasSelenium: sel[id], pasosSinCodigo: pasos,
      minutos: {
        jasmine: jas[id] * S.minutosPorLinea.jasmine + 4 / ESCENARIOS.length, // 4 líneas comunes (require y ayudas)
        selenium: (sel[id] + comunSel / ESCENARIOS.length) * S.minutosPorLinea.selenium,
        sinCodigo: pasos * S.minutosPorPasoSinCodigo + (objetos * S.minutosPorObjetoRepositorio) / ESCENARIOS.length,
      } };
  });
  return { filas, comunSelenium: comunSel, objetosRepositorio: objetos };
}

// ---------- Mantenibilidad: localizadores que dejan de funcionar en la interfaz v2 ----------
async function localizadoresRotos() {
  const { crearNavegador } = require('../selenium/navegador');
  const { LOCALIZADORES } = require('../selenium/pagina');
  const { By } = require('selenium-webdriver');
  const driver = await crearNavegador();
  try {
    await driver.get(require('url').pathToFileURL(path.join(RAIZ, 'web/index_v2.html')).href);
    const sel = [];
    for (const [n, loc] of Object.entries(LOCALIZADORES)) if (!(await driver.findElements(loc)).length) sel.push(n);
    const objetos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'codeless/objetos.json'), 'utf8'));
    const sin = [], reparados = [];
    for (const n of Object.keys(objetos)) {
      const o = objetos[n];
      const alternativas = [o.id && By.id(o.id), o.etiqueta && By.xpath(`//label[normalize-space()="${o.etiqueta}"]`),
        o.etiqueta && By.xpath(`//label[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZ','abcdefghijklmnopqrstuvwxyz'),"${o.etiqueta.split(' ').pop().toLowerCase()}")]`),
        o.texto && By.xpath(`//button[normalize-space()="${o.texto}"]`), o.clase && By.css(`.${o.clase}`)].filter(Boolean);
      const ok = [];
      for (const a of alternativas) ok.push((await driver.findElements(a)).length === 1);
      if (!ok.some(Boolean)) sin.push(n); else if (!ok[0]) reparados.push(n);
    }
    return { selenium: sel, sinCodigo: sin, sinCodigoAutoReparados: reparados };
  } finally { await driver.quit(); }
}

async function main() {
  const res = { deteccion: {}, tiempos: {}, mantenimiento: {} };
  // 1. Detección de defectos
  for (const enf of ENFOQUES) {
    res.deteccion[enf] = {};
    for (let d = 0; d <= 12; d++) {
      const r = porId(await correr(enf, { DEFECTO: String(d), VERSION_UI: 'v1' }));
      res.deteccion[enf][d] = ESCENARIOS.filter((id) => r[id] && r[id].estado !== 'aprobado');
      process.stdout.write(`\r  detección: ${enf} defecto ${d}/12   `);
    }
  }
  // 2. Tiempos de ejecución (versión sin defectos)
  for (const enf of ENFOQUES) {
    res.tiempos[enf] = Object.fromEntries(ESCENARIOS.map((id) => [id, []]));
    for (let k = 0; k < REPETICIONES; k++) {
      const r = porId(await correr(enf, { DEFECTO: '0', VERSION_UI: 'v1' }));
      ESCENARIOS.forEach((id) => res.tiempos[enf][id].push(r[id].duracionMs));
      process.stdout.write(`\r  tiempos: ${enf} repetición ${k + 1}/${REPETICIONES}   `);
    }
  }
  // 3. Mantenibilidad (rediseño v2)
  for (const enf of ENFOQUES) {
    const r = await correr(enf, { DEFECTO: '0', VERSION_UI: 'v2' });
    res.mantenimiento[enf] = { rotos: r.filter((x) => x.estado !== 'aprobado').map((x) => x.id) };
  }
  const loc = await localizadoresRotos();
  res.mantenimiento.selenium.localizadores = loc.selenium;
  res.mantenimiento.sinCodigo.localizadores = loc.sinCodigo;
  res.mantenimiento.sinCodigo.autoReparados = loc.sinCodigoAutoReparados;
  res.mantenimiento.jasmine.localizadores = [];
  process.stdout.write('\n');

  // 4. Esfuerzo y análisis estadístico
  const esf = esfuerzo();
  res.esfuerzo = esf;
  const defectosDetectados = (enf) => Object.keys(DEFECTOS).filter((d) => res.deteccion[enf][d].length > 0).map(Number);
  const porEscenario = (enf) => ESCENARIOS.map((id) => Object.keys(DEFECTOS).filter((d) => res.deteccion[enf][d].includes(id)).length);
  const tMedio = (enf) => ESCENARIOS.map((id) => est.media(res.tiempos[enf][id]));
  const minutos = (enf) => esf.filas.map((f) => f.minutos[enf]);
  const falsosPositivos = Object.fromEntries(ENFOQUES.map((e) => [e, res.deteccion[e][0]]));

  const tabla = ENFOQUES.map((e) => { const det = defectosDetectados(e); return [det.length, 12 - det.length]; });
  const tipos = (e, tipo) => defectosDetectados(e).filter((d) => DEFECTOS[d].tipo === tipo).length;
  const todosPuntos = ENFOQUES.flatMap((e) => esf.filas.map((f, i) => ({ esfuerzo: f.minutos[e], detectados: porEscenario(e)[i], tiempo: tMedio(e)[i] })));
  res.estadistica = {
    tiempoEjecucion: { anova: est.anova(ENFOQUES.map(tMedio)), kruskal: est.kruskal(ENFOQUES.map(tMedio)), levene: est.levene(ENFOQUES.map(tMedio)),
      welchSeleniumVsSinCodigo: est.welch(tMedio('selenium'), tMedio('sinCodigo')),
      descriptivos: Object.fromEntries(ENFOQUES.map((e) => [e, { media: est.media(tMedio(e)), desv: est.desv(tMedio(e)), varianza: est.varianza(tMedio(e)) }])) },
    esfuerzo: { anova: est.anova(ENFOQUES.map(minutos)), kruskal: est.kruskal(ENFOQUES.map(minutos)), levene: est.levene(ENFOQUES.map(minutos)),
      welchJasmineVsSelenium: est.welch(minutos('jasmine'), minutos('selenium')),
      descriptivos: Object.fromEntries(ENFOQUES.map((e) => [e, { total: est.suma(minutos(e)), media: est.media(minutos(e)), desv: est.desv(minutos(e)), varianza: est.varianza(minutos(e)) }])) },
    deteccion: { chiCuadrado: est.chiCuadrado(tabla), kruskalPorEscenario: est.kruskal(ENFOQUES.map(porEscenario)),
      porEnfoque: Object.fromEntries(ENFOQUES.map((e) => [e, { detectados: defectosDetectados(e), logica: tipos(e, 'lógica'), interfaz: tipos(e, 'interfaz'), porcentaje: (100 * defectosDetectados(e).length) / 12 }])),
      falsosPositivos },
    correlaciones: {
      esfuerzoVsDeteccion: { pearson: est.pearson(todosPuntos.map((p) => p.esfuerzo), todosPuntos.map((p) => p.detectados)), spearman: est.spearman(todosPuntos.map((p) => p.esfuerzo), todosPuntos.map((p) => p.detectados)) },
      tiempoVsDeteccion: { spearman: est.spearman(todosPuntos.map((p) => p.tiempo), todosPuntos.map((p) => p.detectados)) },
    },
  };

  // 5. ROI a 6 meses
  const roi = (enf, licencia) => {
    const desarrollo = (est.suma(minutos(enf)) / 60) * S.tarifaHoraUSD;
    const rotos = res.mantenimiento[enf].rotos.length;
    const locs = res.mantenimiento[enf].localizadores.length;
    const mantenimientoMes = S.cambiosDeInterfazPorMes * (locs * S.minutosPorLocalizadorAReparar + (rotos ? 15 : 0)) / 60 * S.tarifaHoraUSD;
    const tasa = defectosDetectados(enf).length / 12;
    // Solo se ahorra la parte de la regresión manual que el enfoque puede reemplazar (proporcional a lo que detecta)
    const ejecucionManualEvitada = (S.ejecucionesRegresionPorMes * ESCENARIOS.length * S.minutosManualesPorEscenario / 60) * S.tarifaHoraUSD * tasa;
    const beneficioDefectos = S.defectosNuevosPorMes * tasa * S.horasAhorradasPorDefectoDetectado * S.tarifaHoraUSD;
    const lic = enf === 'sinCodigo' ? licencia : 0;
    const meses = [];
    let costo = desarrollo, beneficio = 0;
    for (let m = 1; m <= 6; m++) {
      costo += mantenimientoMes + lic;
      beneficio += ejecucionManualEvitada + beneficioDefectos;
      meses.push({ mes: m, costo, beneficio, roi: (beneficio - costo) / costo });
    }
    return { desarrollo, mantenimientoMes, licenciaMes: lic, beneficioMes: ejecucionManualEvitada + beneficioDefectos, meses,
      roi6: meses[5].roi, equilibrio: (meses.find((x) => x.beneficio >= x.costo) || {}).mes || null };
  };
  res.roi = Object.fromEntries(ENFOQUES.map((e) => [e, roi(e, S.licenciaSinCodigoUSDMes)]));
  res.roiSensibilidad = S.rangoLicenciaSinCodigo.map((l) => ({ licencia: l, roi6: roi('sinCodigo', l).roi6 }));
  res.supuestos = S;
  res.defectos = DEFECTOS;
  fs.writeFileSync(path.join(RAIZ, 'resultados/comparacion.json'), JSON.stringify(res, null, 2));

  const e = res.estadistica;
  console.log('Defectos detectados:', ENFOQUES.map((x) => `${x} ${e.deteccion.porEnfoque[x].detectados.length}/12`).join(', '));
  console.log('Tiempo medio por escenario (ms):', ENFOQUES.map((x) => `${x} ${e.tiempoEjecucion.descriptivos[x].media.toFixed(1)}`).join(', '));
  console.log(`ANOVA tiempo F=${e.tiempoEjecucion.anova.F.toFixed(2)} p=${e.tiempoEjecucion.anova.p.toExponential(2)}; chi² detección=${e.deteccion.chiCuadrado.x2.toFixed(2)} p=${e.deteccion.chiCuadrado.p.toFixed(4)}`);
  console.log('Escenarios rotos en v2:', ENFOQUES.map((x) => `${x} ${res.mantenimiento[x].rotos.length}`).join(', '));
  console.log('ROI 6 meses:', ENFOQUES.map((x) => `${x} ${(res.roi[x].roi6 * 100).toFixed(0)} %`).join(', '));
}
main();
