const { busquedaBinaria } = require('../src/busqueda');

describe('Pruebas unitarias para el algoritmo de Búsqueda Binaria', () => {
  const datosBase = [1, 3, 5, 7, 9];

  it('debería encontrar un elemento ubicado en el centro', () => {
    expect(busquedaBinaria(datosBase, 5)).toBe(2);
  });

  it('debería encontrar el primer elemento del arreglo', () => {
    expect(busquedaBinaria(datosBase, 1)).toBe(0);
  });

  it('debería encontrar el último elemento del arreglo', () => {
    expect(busquedaBinaria(datosBase, 9)).toBe(4);
  });

  it('debería retornar -1 si el número no existe en el arreglo', () => {
    expect(busquedaBinaria(datosBase, 6)).toBe(-1);
  });

  it('debería retornar -1 si el objetivo es menor que el valor mínimo', () => {
    expect(busquedaBinaria(datosBase, -2)).toBe(-1);
  });

  it('debería retornar -1 si el objetivo es mayor que el valor máximo', () => {
    expect(busquedaBinaria(datosBase, 15)).toBe(-1);
  });

  it('debería retornar -1 al buscar en un arreglo vacío', () => {
    expect(busquedaBinaria([], 5)).toBe(-1);
  });

  it('debería encontrar el elemento en un arreglo de un solo ítem', () => {
    expect(busquedaBinaria([8], 8)).toBe(0);
  });

  it('debería retornar -1 si no encuentra el ítem en un arreglo unitario', () => {
    expect(busquedaBinaria([8], 3)).toBe(-1);
  });

  it('debería funcionar correctamente con números negativos', () => {
    expect(busquedaBinaria([-9, -5, -2, 0, 4], -5)).toBe(1);
  });

  it('debería encontrar números decimales o flotantes', () => {
    expect(busquedaBinaria([0.1, 0.5, 1.5, 3.7], 1.5)).toBe(2);
  });

  it('debería manejar arreglos con elementos duplicados devolviendo un índice válido', () => {
    const elementos = [2, 4, 4, 4, 7];
    const res = busquedaBinaria(elementos, 4);
    expect(res).toBeGreaterThanOrEqual(0);
    expect(res).toBeLessThan(elementos.length);
    expect(elementos[res]).toBe(4);
  });

  it('debería funcionar en arreglos con una cantidad par de elementos', () => {
    expect(busquedaBinaria([2, 4, 6, 8], 6)).toBe(2);
  });

  it('debería rendir bien con un volumen grande de datos (mil elementos)', () => {
    const listaGrande = Array.from({ length: 1000 }, (_, i) => i * 2);
    expect(busquedaBinaria(listaGrande, 998)).toBe(499);
  });

  it('debería lanzar un TypeError si el primer argumento no es un arreglo', () => {
    expect(() => busquedaBinaria('1,3,5', 3)).toThrowError(TypeError);
  });

  it('debería lanzar un TypeError si el objetivo no es un número', () => {
    expect(() => busquedaBinaria(datosBase, '3')).toThrowError(TypeError);
  });

  it('debería rechazar NaN como objetivo de búsqueda', () => {
    expect(() => busquedaBinaria(datosBase, NaN)).toThrowError(TypeError);
  });

  it('debería rechazar Infinity como objetivo', () => {
    expect(() => busquedaBinaria(datosBase, Infinity)).toThrowError(TypeError);
  });

  it('no debería alterar ni mutar el arreglo original', () => {
    const original = [1, 3, 5, 7];
    const copiaSegura = [...original];
    busquedaBinaria(original, 3);
    expect(original).toEqual(copiaSegura);
  });

  it('debería ubicar el número cero de forma correcta', () => {
    expect(busquedaBinaria([-4, -1, 0, 2, 9], 0)).toBe(2);
  });
});