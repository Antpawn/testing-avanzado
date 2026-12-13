'use strict';
// DEMOSTRACIÓN: pruebas inestables (flaky) escritas a propósito para validar el detector de métricas.
// No forman parte del conjunto oficial: solo las usa `npm run metricas`.
const { busquedaBinaria } = require('../src/busqueda');

let cache = null; // estado compartido entre pruebas (mala práctica intencional)

describe('DEMO pruebas inestables', () => {
  it('depende del azar', () => {
    const lista = Array.from({ length: 10 }, (_, i) => i);
    const v = Math.floor(Math.random() * 12); // a veces busca 10 u 11, que no existen
    expect(busquedaBinaria(lista, v)).toBe(v);
  });

  it('prepara una caché compartida', () => {
    cache = [2, 4, 6];
    expect(cache.length).toBe(3);
  });

  it('depende del orden (usa la caché de otra prueba)', () => {
    expect(busquedaBinaria(cache || [], 4)).toBe(1);
  });

  it('depende del tiempo de respuesta', async () => {
    const inicio = Date.now();
    await new Promise((r) => setTimeout(r, 4));
    let x = 0;
    const n = Math.random() * 8e6; // carga variable entre 0 y unos pocos milisegundos
    for (let i = 0; i < n; i++) x += i;
    expect(Date.now() - inicio).toBeLessThan(x >= 0 ? 9 : 0);
  });
});
