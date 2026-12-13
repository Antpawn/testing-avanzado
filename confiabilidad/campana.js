'use strict';
/**
 * Genera el historial de fallas de cada módulo con una campaña de pruebas por inyección de fallas:
 *  - Cada mutante que Stryker logró eliminar es una falla latente real del código (fallas conocidas).
 *  - La campaña ejecuta entradas aleatorias que siguen el perfil de uso (perfil operacional) del módulo.
 *  - Una falla "se manifiesta" en la primera ejecución cuyo resultado difiere del código correcto.
 * El resultado, por módulo, es la lista de instantes de falla (número de ejecución), es decir,
 * los datos de entrada clásicos de los modelos de crecimiento de confiabilidad (SMERFS, CASRE, SFRAT).
 */
const fs = require('fs');
const path = require('path');
const Module = require('module');

const SRC = path.join(__dirname, '..', 'src');

function azar(semilla) { let s = semilla >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
const elegir = (r, pesos) => { // pesos: { valor: peso }
  const total = Object.values(pesos).reduce((a, b) => a + b, 0);
  let x = r() * total;
  for (const [v, p] of Object.entries(pesos)) { if ((x -= p) <= 0) return v; }
  return Object.keys(pesos).pop();
};

/** Perfil operacional: cómo usan realmente el sistema los clientes (pesos relativos supuestos). */
const PERFIL = {
  tipoPasajero: { Adulto: 60, Estudiante: 18, TerceraEdad: 12, Discapacidad: 5, Menor: 5 },
  destino: { Quito: 30, Guayaquil: 30, Cuenca: 15, Loja: 10, Manta: 15 },
  metodoPago: { TarjetaCredito: 25, TarjetaDebito: 35, Transferencia: 10, BilleteraMovil: 15, Efectivo: 15 },
  canal: { AppAndroid: 35, AppIOS: 15, WebChrome: 25, WebFirefox: 5, Taquilla: 20 },
  clase: { Normal: 60, SemiCama: 30, Ejecutivo: 10 },
  boletos: { 1: 55, 2: 25, 3: 10, 4: 5, 5: 5 },
  pasarela: { aprobado: 88, rechazado: 7, TIEMPO_AGOTADO: 4, otro: 1 },
};
const compra = (r) => {
  const c = Object.fromEntries(['tipoPasajero', 'destino', 'metodoPago', 'canal', 'clase'].map((k) => [k, elegir(r, PERFIL[k])]));
  c.boletos = Number(elegir(r, PERFIL.boletos));
  return c;
};
const ocupados = (r, max = 40) => {
  const n = Math.floor(r() * max * 0.9);
  const s = new Set();
  while (s.size < n) s.add(1 + Math.floor(r() * max));
  return [...s];
};
const respuestas = (r) => Array.from({ length: 3 }, () => elegir(r, PERFIL.pasarela));
const pasarela = (lista) => { let i = 0; return { autorizar: async () => {
  const x = lista[Math.min(i++, lista.length - 1)];
  if (x === 'TIEMPO_AGOTADO') throw Object.assign(new Error('timeout'), { codigo: 'TIEMPO_AGOTADO' });
  if (x === 'otro') throw new Error('falla de red');
  return { estado: x, id: 'T' + i };
} }; };

/** Generador de entradas por módulo (función de uso) y forma de invocarlo. */
const USO = {
  busqueda: { generar: (r) => { const l = ocupados(r).sort((a, b) => a - b); return [r() < 0.02 ? 'x' : l, r() < 0.01 ? NaN : 1 + Math.floor(r() * 42)]; },
    invocar: (m, a) => m.busquedaBinaria(...a) },
  tarifas: { generar: (r) => [r() < 0.03 ? { ...compra(r), boletos: 0 } : compra(r)], invocar: (m, a) => m.calcularTotal(...a) },
  reservas: { generar: (r) => { const cl = elegir(r, PERFIL.clase); return [ocupados(r, 40), Number(elegir(r, PERFIL.boletos)), cl]; },
    invocar: (m, a) => m.asignarAsientos(...a) },
  pagos: { generar: (r) => { const c = compra(r); return [{ idCompra: 'C' + Math.floor(r() * 1e6), monto: r() < 0.02 ? 0 : Math.round(r() * 8000) / 100 + 1, metodo: c.metodoPago }, respuestas(r)]; },
    invocar: (m, a) => m.procesarPago(a[0], pasarela(a[1])) },
  venta: { generar: (r) => [{ ...compra(r), id: 'V' + Math.floor(r() * 1e6) }, ocupados(r, 24), respuestas(r)],
    invocar: (m, a) => m.vender(a[0], a[1], pasarela(a[2])) },
};

function cargarDesdeTexto(codigo, archivo) {
  const m = new Module(archivo, module);
  m.filename = archivo;
  m.paths = Module._nodeModulePaths(path.dirname(archivo));
  m._compile(codigo, archivo);
  return m.exports;
}
function aplicarMutante(fuente, loc, reemplazo) {
  const lineas = fuente.split('\n');
  const offset = (p) => lineas.slice(0, p.line - 1).reduce((a, l) => a + l.length + 1, 0) + p.column - 1;
  return fuente.slice(0, offset(loc.start)) + reemplazo + fuente.slice(offset(loc.end));
}
async function salida(fn) {
  try { return JSON.stringify(await fn()); } catch (e) { return `ERROR ${e.name}: ${e.message}`; }
}

/** Tasa de activación θ de cada falla: fracción de entradas del perfil de uso en que la falla produce un resultado distinto. */
async function tasasActivacion(modulo, mutantes, fuente, { muestras = 3000, semilla = 0 } = {}) {
  const archivo = path.join(SRC, `${modulo}.js`);
  const original = require(archivo);
  const r = azar(semilla * 7919 + 17 + modulo.length);
  const entradas = Array.from({ length: muestras }, () => USO[modulo].generar(r));
  const esperadas = [];
  for (const e of entradas) esperadas.push(await salida(() => USO[modulo].invocar(original, e)));
  const tasas = [];
  for (const m of mutantes) {
    let mod;
    try { mod = cargarDesdeTexto(aplicarMutante(fuente, m.location, m.replacement), archivo); } catch { continue; }
    let k = 0;
    for (let i = 0; i < entradas.length; i++) if ((await salida(() => USO[modulo].invocar(mod, entradas[i]))) !== esperadas[i]) k++;
    tasas.push({ mutante: m, theta: k / entradas.length });
  }
  return tasas;
}

/** Ejecuta la campaña para un módulo y devuelve los instantes de falla (ordenados). */
async function campana(modulo, mutantes, fuente, { ejecuciones = 2000, semilla = 1 } = {}) {
  const archivo = path.join(SRC, `${modulo}.js`);
  const original = require(archivo);
  const r = azar(semilla * 9973 + modulo.length);
  const entradas = Array.from({ length: ejecuciones }, () => USO[modulo].generar(r));
  const esperadas = [];
  for (const e of entradas) esperadas.push(await salida(() => USO[modulo].invocar(original, e)));
  const instantes = [];
  for (const m of mutantes) {
    let mod;
    try { mod = cargarDesdeTexto(aplicarMutante(fuente, m.location, m.replacement), archivo); } catch { continue; }
    for (let i = 0; i < entradas.length; i++) {
      if ((await salida(() => USO[modulo].invocar(mod, entradas[i]))) !== esperadas[i]) { instantes.push({ t: i + 1, falla: `${m.mutatorName}@${m.location.start.line}` }); break; }
    }
  }
  return { modulo, ejecuciones, fallasLatentes: mutantes.length, instantes: instantes.sort((a, b) => a.t - b.t) };
}

const cacheTasas = {};
/**
 * Campaña completa: todos los módulos, a partir del informe JSON de Stryker.
 * Se clasifican las fallas por su tasa de activación θ bajo el perfil de uso: inactivas (θ = 0), sutiles (θ ≤ 2 %)
 * y groseras (θ > 2 %). Con `umbral` se puede limitar la campaña a las fallas con θ ≤ umbral.
 */
async function generarHistorial(informeStryker, { umbral = 1, incluirInactivas = false, ...opciones } = {}) {
  const r = JSON.parse(fs.readFileSync(informeStryker, 'utf8'));
  const salidaTotal = {};
  for (const [archivo, datos] of Object.entries(r.files)) {
    const modulo = path.basename(archivo, '.js');
    const mutantes = datos.mutants.filter((m) => m.status === 'Killed' || m.status === 'Survived');
    cacheTasas[modulo] ||= await tasasActivacion(modulo, mutantes, datos.source);
    const sutiles = cacheTasas[modulo].filter((x) => (incluirInactivas || x.theta > 0) && x.theta <= umbral);
    salidaTotal[modulo] = { ...(await campana(modulo, sutiles.map((x) => x.mutante), datos.source, opciones)),
      totalMutantes: mutantes.length, groseras: cacheTasas[modulo].filter((x) => x.theta > 0.02).length,
      sutiles: cacheTasas[modulo].filter((x) => x.theta > 0 && x.theta <= 0.02).length,
      inactivas: cacheTasas[modulo].filter((x) => x.theta === 0).length, tasas: sutiles.map((x) => x.theta) };
  }
  return salidaTotal;
}

module.exports = { generarHistorial, PERFIL, USO };
