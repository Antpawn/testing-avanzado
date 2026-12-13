'use strict';
/**
 * Generación de casos combinatorios t-wise con el algoritmo IPOG (In-Parameter-Order-General),
 * el mismo enfoque que usa la herramienta ACTS del NIST, con soporte de restricciones.
 */
function combinaciones(arr, k) {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [x, ...resto] = arr;
  return [...combinaciones(resto, k - 1).map((c) => [x, ...c]), ...combinaciones(resto, k)];
}
function producto(listas) {
  return listas.reduce((acc, l) => acc.flatMap((a) => l.map((v) => [...a, v])), [[]]);
}

/** Todas las asignaciones completas válidas (el dominio es pequeño, se enumera una vez). */
function completasValidas(parametros, valido) {
  const nombres = Object.keys(parametros);
  return producto(nombres.map((n) => parametros[n])).map((vals) => Object.fromEntries(nombres.map((n, i) => [n, vals[i]]))).filter(valido);
}

/** Tuplas t-wise válidas (las que aparecen en al menos una asignación completa válida). */
function tuplasValidas(parametros, valido, t) {
  const nombres = Object.keys(parametros);
  const completas = completasValidas(parametros, valido);
  const tuplas = new Set();
  for (const grupo of combinaciones(nombres, t)) for (const c of completas) tuplas.add(grupo.map((n) => `${n}=${c[n]}`).join('|'));
  return { tuplas, completas };
}

const claveDe = (grupo, caso) => grupo.map((n) => `${n}=${caso[n]}`).join('|');

function ipog(parametros, valido, t = 2) {
  const nombres = Object.keys(parametros);
  const { tuplas, completas } = tuplasValidas(parametros, valido, t);
  const extensible = (parcial) => valido(parcial) && completas.some((c) => Object.entries(parcial).every(([k, v]) => v === undefined || c[k] === v));
  // 1. Inicio: todas las combinaciones válidas de los primeros t parámetros
  let casos = producto(nombres.slice(0, t).map((n) => parametros[n]))
    .map((vals) => Object.fromEntries(nombres.slice(0, t).map((n, i) => [n, vals[i]]))).filter(extensible);
  for (let i = t; i < nombres.length; i++) {
    const p = nombres[i];
    const grupos = combinaciones(nombres.slice(0, i), t - 1).map((g) => [...g, p]);
    const pendientes = new Set([...tuplas].filter((k) => grupos.some((g) => k.startsWith(`${g[0]}=`) && k.split('|').map((x) => x.split('=')[0]).join() === g.join())));
    // 2. Crecimiento horizontal: elegir para cada caso el valor de p que cubra más tuplas pendientes
    for (const caso of casos) {
      let mejor = null, mejorN = -1;
      for (const v of parametros[p]) {
        const prueba = { ...caso, [p]: v };
        if (!extensible(prueba)) continue;
        const n = grupos.filter((g) => g.every((x) => prueba[x] !== undefined) && pendientes.has(claveDe(g, prueba))).length;
        if (n > mejorN) { mejor = v; mejorN = n; }
      }
      caso[p] = mejor;
      if (mejor !== null) for (const g of grupos) if (g.every((x) => caso[x] !== undefined)) pendientes.delete(claveDe(g, caso));
    }
    // 3. Crecimiento vertical: agregar casos (con comodines) para las tuplas que siguen pendientes
    const nuevos = [];
    for (const k of pendientes) {
      const parcial = Object.fromEntries(k.split('|').map((x) => { const [n, v] = x.split('='); return [n, isNaN(v) ? v : Number(v)]; }));
      const destino = nuevos.find((c) => Object.entries(parcial).every(([n, v]) => c[n] === undefined || c[n] === v) && extensible({ ...c, ...parcial }));
      if (destino) Object.assign(destino, parcial); else nuevos.push(parcial);
    }
    casos = [...casos.filter((c) => c[p] !== null), ...nuevos];
  }
  // 4. Completar comodines con valores que mantengan el caso válido
  for (const c of casos) {
    for (const n of nombres) {
      if (c[n] !== undefined && c[n] !== null) continue;
      c[n] = parametros[n].find((v) => extensible({ ...c, [n]: v }));
    }
  }
  return casos.map((c) => Object.fromEntries(nombres.map((n) => [n, c[n]])));
}

/** Verifica qué porcentaje de las tuplas t-wise válidas cubre un conjunto de casos. */
function cobertura(casos, parametros, valido, t) {
  const nombres = Object.keys(parametros);
  const { tuplas } = tuplasValidas(parametros, valido, t);
  const cubiertas = new Set();
  for (const g of combinaciones(nombres, t)) for (const c of casos) cubiertas.add(claveDe(g, c));
  const n = [...tuplas].filter((k) => cubiertas.has(k)).length;
  return { cubiertas: n, total: tuplas.size, porcentaje: (100 * n) / tuplas.size, todosValidos: casos.every(valido) };
}

module.exports = { ipog, cobertura, completasValidas, combinaciones };
