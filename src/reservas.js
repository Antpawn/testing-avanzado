'use strict';
/**
 * Asignación de asientos. Usa la búsqueda binaria para saber si un asiento está ocupado
 * (los asientos ocupados se guardan en una lista ordenada).
 */
const { busquedaBinaria } = require('./busqueda');

const CAPACIDAD = { Normal: 40, SemiCama: 32, Ejecutivo: 24 };

function estaOcupado(ocupados, asiento) {
  return busquedaBinaria(ocupados, asiento) !== -1;
}

/**
 * Devuelve `cantidad` asientos libres y contiguos (los de menor número posible).
 * Si no hay un bloque contiguo, devuelve los primeros libres. Si no alcanza, lanza RangeError.
 */
function asignarAsientos(ocupados, cantidad, clase = 'Normal') {
  if (!Array.isArray(ocupados)) throw new TypeError('ocupados debe ser un arreglo');
  if (!(clase in CAPACIDAD)) throw new RangeError('Clase no válida');
  if (!Number.isInteger(cantidad) || cantidad < 1) throw new RangeError('cantidad debe ser un entero positivo');
  const lista = [...ocupados].sort((a, b) => a - b);
  const capacidad = CAPACIDAD[clase];
  const libres = [];
  for (let n = 1; n <= capacidad; n++) {
    if (!estaOcupado(lista, n)) libres.push(n);
  }
  if (libres.length < cantidad) throw new RangeError('No hay asientos suficientes');
  for (let i = 0; i + cantidad <= libres.length; i++) {
    if (libres[i + cantidad - 1] - libres[i] === cantidad - 1) return libres.slice(i, i + cantidad);
  }
  return libres.slice(0, cantidad);
}

module.exports = { asignarAsientos, estaOcupado, CAPACIDAD };
