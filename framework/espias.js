'use strict';
/**
 * Mocking avanzado con espías personalizados.
 * - crearEspia(nombre): función espía que registra argumentos, contexto, resultado y tiempo.
 * - Comportamientos: devuelve, secuencia, llamaFalso, lanza, resuelve, rechaza, llamaOriginal.
 * - Respuestas por argumentos: espia.cuando(arg1, arg2).devuelve(valor), con comparadores.
 * - mockEstricto(nombre, metodos): falla ante cualquier llamada no configurada.
 * - verificarOrden(...espias): comprueba el orden real de las llamadas.
 */

let reloj = 0; // contador global para ordenar llamadas entre espías
const activos = []; // espías instalados con espiarEn, para restaurarlos tras cada prueba

const cualquiera = (tipo) => ({ __comparador: true, prueba: (v) => (tipo === undefined ? true :
  (tipo === Number ? typeof v === 'number' : tipo === String ? typeof v === 'string' :
    tipo === Boolean ? typeof v === 'boolean' : tipo === Function ? typeof v === 'function' : v instanceof tipo)),
  texto: `cualquiera(${tipo ? tipo.name : ''})` });
const que = (predicado, texto = 'que(predicado)') => ({ __comparador: true, prueba: predicado, texto });
const contiene = (parcial) => ({ __comparador: true, texto: `contiene(${JSON.stringify(parcial)})`,
  prueba: (v) => v != null && Object.keys(parcial).every((k) => coincide(v[k], parcial[k])) });

function iguales(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => iguales(a[k], b[k]));
}
function coincide(real, esperado) {
  return esperado && esperado.__comparador ? esperado.prueba(real) : iguales(real, esperado);
}
const coincidenArgs = (reales, esperados) => reales.length === esperados.length && esperados.every((e, i) => coincide(reales[i], e));

function crearEspia(nombre = 'espia', original) {
  let estrategia = () => undefined;
  const reglas = []; // { args, estrategia }
  const espia = function (...args) {
    const llamada = { args, contexto: this, orden: ++reloj, inicio: process.hrtime.bigint() };
    espia.llamadas.push(llamada);
    const regla = reglas.find((r) => coincidenArgs(args, r.args));
    try {
      llamada.resultado = (regla ? regla.estrategia : estrategia).apply(this, args);
      return llamada.resultado;
    } catch (e) {
      llamada.error = e;
      throw e;
    } finally {
      llamada.duracionNs = Number(process.hrtime.bigint() - llamada.inicio);
    }
  };
  const configurador = (asignar) => ({
    devuelve: (v) => asignar(() => v),
    secuencia: (...valores) => { let i = 0; return asignar(() => valores[Math.min(i++, valores.length - 1)]); },
    llamaFalso: (fn) => asignar(fn),
    lanza: (error) => asignar(() => { throw (typeof error === 'string' ? new Error(error) : error); }),
    resuelve: (v) => asignar(() => Promise.resolve(v)),
    rechaza: (e) => asignar(() => Promise.reject(e)),
    llamaOriginal: () => asignar(function (...a) { return original.apply(this, a); }),
  });
  espia.esEspia = true;
  espia.nombre = nombre;
  espia.llamadas = [];
  espia.y = configurador((fn) => { estrategia = fn; return espia; });
  espia.cuando = (...args) => configurador((fn) => { reglas.push({ args, estrategia: fn }); return espia; });
  espia.vecesLlamado = () => espia.llamadas.length;
  espia.fueLlamadoCon = (...args) => espia.llamadas.some((l) => coincidenArgs(l.args, args));
  espia.argumentos = (i) => (espia.llamadas[i] || {}).args;
  espia.reiniciar = () => { espia.llamadas = []; };
  if (original) espia.y.llamaOriginal();
  // Alias con nombres de Jasmine para mantener compatibilidad.
  espia.and = { returnValue: espia.y.devuelve, returnValues: espia.y.secuencia, callFake: espia.y.llamaFalso,
    throwError: espia.y.lanza, resolveTo: espia.y.resuelve, rejectWith: espia.y.rechaza, callThrough: espia.y.llamaOriginal };
  espia.calls = { count: () => espia.llamadas.length, argsFor: (i) => espia.argumentos(i),
    mostRecent: () => espia.llamadas[espia.llamadas.length - 1], reset: espia.reiniciar };
  return espia;
}

/** Reemplaza obj[metodo] por un espía; se restaura automáticamente al final de la prueba. */
function espiarEn(obj, metodo) {
  const original = obj[metodo];
  if (typeof original !== 'function') throw new Error(`${metodo} no es una función`);
  const espia = crearEspia(metodo, original);
  espia.y.devuelve(undefined);
  obj[metodo] = espia;
  activos.push(() => { obj[metodo] = original; });
  return espia;
}

/**
 * Mock estricto: solo acepta los métodos declarados; cualquier llamada sin respuesta configurada
 * o con argumentos inesperados lanza un error que hace fallar la prueba.
 */
function mockEstricto(nombre, metodos) {
  const mock = {};
  for (const m of metodos) {
    const espia = crearEspia(`${nombre}.${m}`);
    espia.y.llamaFalso((...args) => {
      throw new Error(`Llamada no esperada: ${nombre}.${m}(${args.map((a) => JSON.stringify(a)).join(', ')})`);
    });
    mock[m] = espia;
  }
  return new Proxy(mock, {
    get(destino, prop) {
      if (prop in destino || typeof prop === 'symbol' || prop === 'then' || prop === 'toJSON') return destino[prop];
      throw new Error(`${nombre} no tiene el método "${String(prop)}"`);
    },
  });
}

function verificarOrden(...espias) {
  const ordenes = espias.map((e) => (e.llamadas[0] ? e.llamadas[0].orden : Infinity));
  for (let i = 1; i < ordenes.length; i++) {
    if (ordenes[i - 1] >= ordenes[i]) {
      throw new Error(`Orden incorrecto: se esperaba ${espias.map((e) => e.nombre).join(' → ')}`);
    }
  }
  return true;
}

function restaurarTodos() {
  while (activos.length) activos.pop()();
}

module.exports = { crearEspia, espiarEn, mockEstricto, verificarOrden, restaurarTodos, cualquiera, que, contiene, iguales, coincide };
