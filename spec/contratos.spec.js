'use strict';
/* eslint-disable sonarjs/assertions-in-tests -- fc.assert sí es una afirmación (falso positivo de la regla) */
// Contract testing en dos niveles: (1) diseño por contrato con las firmas y (2) pactos consumidor-proveedor.
const fc = require('fast-check');
const { busquedaBinaria } = require('../src/busqueda');
const { procesarPago } = require('../src/pagos');
const firmas = require('../contratos/firmas');
const { cumpleTipo } = require('../framework/integracion');
const { cargarPacto, dobleDesdePacto, verificarProveedor } = require('../contratos/pacto');
const sandbox = require('../contratos/pasarela_sandbox');

describe('Contrato de busquedaBinaria (precondición → postcondición)', () => {
  const firma = firmas['busqueda.busquedaBinaria'];
  it('toda entrada que cumple la precondición produce un resultado que cumple la postcondición', () => {
    const entrada = fc.tuple(fc.array(fc.integer({ min: -99, max: 99 })).map((a) => a.sort((x, y) => x - y)), fc.integer({ min: -99, max: 99 }));
    fc.assert(fc.property(entrada, (args) => {
      const pre = firma.parametros.flatMap((p, i) => cumpleTipo(args[i], p, p.nombre));
      return pre.length > 0 || firma.post(busquedaBinaria(...args), args);
    }), { numRuns: 500, seed: 11 });
  });
  it('toda entrada que viola la precondición de tipos lanza el error declarado', () => {
    for (const args of [[null, 1], [{}, 1], ['abc', 2], [[1, 2], '2'], [[1, 2], NaN], [[1], -Infinity]]) {
      expect(() => busquedaBinaria(...args)).toThrowError(firma.errores[0]);
    }
  });
  it('documenta el límite del contrato: una lista desordenada viola la precondición y el resultado no está garantizado', () => {
    const args = [[5, 1, 3], 5];
    expect(cumpleTipo(args[0], firma.parametros[0], 'lista')).toContain('lista: no está ordenado');
    expect(busquedaBinaria(...args)).toBe(-1); // el 5 existe, pero la precondición no se cumplió
  });
});

describe('Pacto reservas → busqueda (consumidor-proveedor)', () => {
  const pacto = cargarPacto('pacto-reservas-busqueda.json');
  it('lado consumidor: reservas funciona con un doble generado desde el pacto', () => {
    const doble = dobleDesdePacto(pacto);
    const estaOcupado = (lista, n) => doble(lista, n) !== -1; // misma regla que reservas.estaOcupado
    expect([1, 2, 3, 4, 5].map((n) => estaOcupado([1, 2, 5], n))).toEqual([true, true, false, false, true]);
  });
  it('lado proveedor: la búsqueda binaria real cumple todas las interacciones del pacto', async () => {
    const r = await verificarProveedor(pacto, busquedaBinaria);
    expect(r.filter((x) => !x.ok)).toEqual([]);
    expect(r).toHaveSize(7);
  });
});

describe('Pacto pagos → pasarela externa', () => {
  const pacto = cargarPacto('pacto-pagos-pasarela.json');
  it('lado consumidor: pagos interpreta aprobado, rechazado y tiempo agotado según el pacto', async () => {
    const pasarela = { autorizar: dobleDesdePacto(pacto, true) };
    expect((await procesarPago({ idCompra: 'P1', monto: 10, metodo: 'TarjetaDebito' }, pasarela)).estado).toBe('aprobado');
    expect((await procesarPago({ idCompra: 'P2', monto: 9999, metodo: 'TarjetaCredito' }, pasarela)).estado).toBe('rechazado');
    await expectAsync(procesarPago({ idCompra: 'P3', monto: 1, metodo: 'Transferencia' }, pasarela)).toBeRejected();
  });
  it('lado proveedor: la pasarela de pruebas (sandbox) cumple el pacto', async () => {
    const r = await verificarProveedor(pacto, sandbox.autorizar);
    expect(r.filter((x) => !x.ok)).toEqual([]);
  });
});
