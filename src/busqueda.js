'use strict';

/**
 * Función para buscar un valor en una lista ordenada usando el método de búsqueda binaria.
 */
function busquedaBinaria(lista, valorBuscado) {
  // Validaciones básicas de entrada
  if (!Array.isArray(lista)) {
    throw new TypeError('Error: El primer parámetro debe ser una lista/arreglo.');
  }
  if (typeof valorBuscado !== 'number' || !Number.isFinite(valorBuscado)) {
    throw new TypeError('Error: El valor a buscar tiene que ser un número válido.');
  }

  let inicio = 0;
  let fin = lista.length - 1;

  while (inicio <= fin) {
    // Calculamos la posición del medio
    let mitad = Math.floor((inicio + fin) / 2);

    if (lista[mitad] === valorBuscado) {
      return mitad; // Lo encontramos y devolvemos su índice
    } 
    
    if (lista[mitad] < valorBuscado) {
      inicio = mitad + 1; // Buscamos en la mitad derecha
    } else {
      fin = mitad - 1;    // Buscamos en la mitad izquierda
    }
  }

  return -1; // No está en el arreglo
}

module.exports = { busquedaBinaria };