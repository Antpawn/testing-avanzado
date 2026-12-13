'use strict';
// Pruebas escritas con la misma sintaxis de Jasmine, ejecutadas por el framework híbrido.
const { describe, it, beforeEach, expect } = require('../../framework/hibrido');
const { busquedaBinaria } = require('../../src/busqueda');

describe('Búsqueda binaria (sintaxis Jasmine)', () => {
  let datos;
  beforeEach(() => { datos = [1, 3, 5, 7, 9]; });

  it('encuentra el elemento central', () => expect(busquedaBinaria(datos, 5)).toBe(2));
  it('encuentra los extremos', () => {
    expect(busquedaBinaria(datos, 1)).toBe(0);
    expect(busquedaBinaria(datos, 9)).toBe(4);
  });
  it('devuelve -1 si no existe', () => expect(busquedaBinaria(datos, 6)).toBe(-1));
  it('rechaza una lista que no es arreglo', () => expect(() => busquedaBinaria('1,3', 3)).toThrowError(TypeError));
  it('rechaza NaN', () => expect(() => busquedaBinaria(datos, NaN)).toThrowError(TypeError, /número válido/));
});
