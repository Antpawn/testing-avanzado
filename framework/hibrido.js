'use strict';
/**
 * Núcleo del mini-framework híbrido "Hibrido".
 * Sintaxis compatible con Jasmine (describe, it, beforeEach, afterEach, expect, spyOn, xit, fit)
 * más las extensiones de los módulos espias.js, generador.js e integracion.js.
 */
const util = require('util');
const espias = require('./espias');

const raiz = { nombre: '', hijos: [], pruebas: [], antes: [], despues: [], padre: null };
let actual = raiz;
let hayEnfocadas = false;
let afirmaciones = 0;

function describe(nombre, cuerpo) {
  const grupo = { nombre, hijos: [], pruebas: [], antes: [], despues: [], padre: actual };
  actual.hijos.push(grupo);
  const previo = actual;
  actual = grupo;
  try { cuerpo(); } finally { actual = previo; }
  return grupo;
}
function it(nombre, fn, opciones = {}) {
  const prueba = { nombre, fn, grupo: actual, tiempoLimite: opciones.tiempoLimite || 5000, omitida: false, enfocada: false, meta: opciones.meta || {} };
  actual.pruebas.push(prueba);
  return prueba;
}
const xit = (n, f) => Object.assign(it(n, f), { omitida: true });
const fit = (n, f) => { hayEnfocadas = true; return Object.assign(it(n, f), { enfocada: true }); };
const beforeEach = (fn) => actual.antes.push(fn);
const afterEach = (fn) => actual.despues.push(fn);

class ErrorAfirmacion extends Error {
  constructor(mensaje) { super(mensaje); this.name = 'ErrorAfirmacion'; }
}
const mostrar = (v) => (v instanceof Error ? `${v.name}: ${v.message}` : util.inspect(v, { depth: 4, breakLength: Infinity }));

/** expect(real) con los comparadores más usados de Jasmine y .not */
function expect(real) {
  const crear = (negado) => {
    const verificar = (ok, mensaje) => {
      afirmaciones++;
      if (ok === negado) throw new ErrorAfirmacion((negado ? 'No se esperaba: ' : '') + mensaje);
    };
    const lanzamiento = () => {
      try { real(); } catch (e) { return { lanzo: true, error: e }; }
      return { lanzo: false };
    };
    const m = {
      toBe: (e) => verificar(Object.is(real, e), `${mostrar(real)} sea ${mostrar(e)}`),
      toEqual: (e) => verificar(espias.coincide(real, e), `${mostrar(real)} sea igual a ${mostrar(e)}`),
      toBeCloseTo: (e, d = 2) => verificar(Math.abs(real - e) < 10 ** -d / 2, `${real} ≈ ${e}`),
      toBeTruthy: () => verificar(!!real, `${mostrar(real)} sea verdadero`),
      toBeFalsy: () => verificar(!real, `${mostrar(real)} sea falso`),
      toBeDefined: () => verificar(real !== undefined, 'valor definido'),
      toContain: (e) => verificar(real != null && real.includes(e), `${mostrar(real)} contenga ${mostrar(e)}`),
      toBeGreaterThan: (e) => verificar(real > e, `${real} > ${e}`),
      toBeGreaterThanOrEqual: (e) => verificar(real >= e, `${real} >= ${e}`),
      toBeLessThan: (e) => verificar(real < e, `${real} < ${e}`),
      toBeLessThanOrEqual: (e) => verificar(real <= e, `${real} <= ${e}`),
      toMatch: (re) => verificar(new RegExp(re).test(real), `${mostrar(real)} coincida con ${re}`),
      toThrow: () => verificar(lanzamiento().lanzo, 'que lance una excepción'),
      toThrowError: (Tipo, mensaje) => {
        const r = lanzamiento();
        const ok = r.lanzo && (!Tipo || r.error instanceof Tipo) &&
          (mensaje === undefined || (mensaje instanceof RegExp ? mensaje.test(r.error.message) : r.error.message === mensaje));
        verificar(ok, `que lance ${Tipo ? Tipo.name : 'Error'}${mensaje ? ' ' + mensaje : ''}; lanzó ${r.lanzo ? r.error : 'nada'}`);
      },
      toHaveBeenCalled: () => verificar(real.llamadas.length > 0, `${real.nombre} haya sido llamado`),
      toHaveBeenCalledTimes: (n) => verificar(real.llamadas.length === n, `${real.nombre} llamado ${n} veces (fue ${real.llamadas.length})`),
      toHaveBeenCalledWith: (...a) => verificar(real.fueLlamadoCon(...a), `${real.nombre} llamado con ${mostrar(a)}; llamadas: ${mostrar(real.llamadas.map((l) => l.args))}`),
      toSatisfy: (pred, texto = 'predicado') => verificar(!!pred(real), `${mostrar(real)} cumpla ${texto}`),
    };
    // Alias en español
    Object.assign(m, { aSer: m.toBe, aIgualar: m.toEqual, aLanzar: m.toThrowError, aCumplir: m.toSatisfy });
    return m;
  };
  const r = crear(false);
  r.not = crear(true);
  return r;
}
/** Versión asíncrona: await expectAsync(promesa).toBeRejectedWithError(Tipo) */
function expectAsync(promesa) {
  return {
    toBeResolvedTo: async (e) => { const v = await promesa; expect(v).toEqual(e); },
    toBeRejectedWithError: async (Tipo, mensaje) => {
      let error = null;
      try { await promesa; } catch (e) { error = e; }
      expect(() => { if (error) throw error; }).toThrowError(Tipo, mensaje);
    },
  };
}

function rutaDe(grupo) {
  const partes = [];
  for (let g = grupo; g && g !== raiz; g = g.padre) partes.unshift(g.nombre);
  return partes;
}
function ganchos(grupo, tipo) {
  const lista = [];
  for (let g = grupo; g; g = g.padre) lista.unshift(...g[tipo]);
  return tipo === 'despues' ? lista.reverse() : lista;
}
function conTiempoLimite(promesa, ms, nombre) {
  let t;
  return Promise.race([promesa, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`Tiempo límite de ${ms} ms superado en "${nombre}"`)), ms); })])
    .finally(() => clearTimeout(t));
}
function todasLasPruebas(grupo = raiz, lista = []) {
  lista.push(...grupo.pruebas);
  grupo.hijos.forEach((h) => todasLasPruebas(h, lista));
  return lista;
}
function mezclar(lista, semilla) {
  let s = semilla >>> 0 || 1;
  const azar = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const r = [...lista];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

/** Ejecuta todas las pruebas registradas y devuelve los resultados detallados. */
async function ejecutar({ semilla = null, filtro = null, archivo = '' } = {}) {
  let pruebas = todasLasPruebas();
  if (hayEnfocadas) pruebas = pruebas.filter((p) => p.enfocada);
  if (filtro) pruebas = pruebas.filter((p) => filtro.test([...rutaDe(p.grupo), p.nombre].join(' ')));
  if (semilla !== null) pruebas = mezclar(pruebas, semilla);
  const resultados = [];
  for (const p of pruebas) {
    const nombre = [...rutaDe(p.grupo), p.nombre].join(' › ');
    if (p.omitida) { resultados.push({ nombre, estado: 'omitida', duracionMs: 0, archivo }); continue; }
    const inicio = process.hrtime.bigint();
    afirmaciones = 0;
    let error = null;
    try {
      for (const g of ganchos(p.grupo, 'antes')) await g();
      await conTiempoLimite(Promise.resolve().then(() => p.fn()), p.tiempoLimite, p.nombre);
      if (afirmaciones === 0) throw new ErrorAfirmacion('La prueba no tiene ninguna expectativa');
    } catch (e) {
      error = e;
    } finally {
      try { for (const g of ganchos(p.grupo, 'despues')) await g(); } catch (e) { error = error || e; }
      espias.restaurarTodos();
    }
    resultados.push({ nombre, estado: error ? 'fallida' : 'aprobada', duracionMs: Number(process.hrtime.bigint() - inicio) / 1e6,
      afirmaciones, error: error ? `${error.name}: ${error.message}` : null, archivo, meta: p.meta });
  }
  return resultados;
}

function reiniciar() {
  raiz.hijos = []; raiz.pruebas = []; raiz.antes = []; raiz.despues = [];
  actual = raiz; hayEnfocadas = false;
}

const jasmineCompat = { createSpy: (n) => espias.crearEspia(n), any: espias.cualquiera, objectContaining: espias.contiene };
const spyOn = espias.espiarEn;

module.exports = { describe, it, xit, fit, beforeEach, afterEach, expect, expectAsync, spyOn, jasmine: jasmineCompat,
  ejecutar, reiniciar, ErrorAfirmacion, ...espias };
