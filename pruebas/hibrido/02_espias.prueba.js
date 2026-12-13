'use strict';
// Mocking avanzado con espías personalizados sobre el módulo de pagos y el flujo de venta.
const h = require('../../framework/hibrido');
const { describe, it, expect, expectAsync, crearEspia, espiarEn, mockEstricto, verificarOrden, cualquiera, contiene } = h;
const { procesarPago, ErrorPago, REINTENTOS } = require('../../src/pagos');
const tarifas = require('../../src/tarifas');
const { vender } = require('../../src/venta');

const tiempoAgotado = () => Object.assign(new Error('timeout'), { codigo: 'TIEMPO_AGOTADO' });
const compra = { id: 'A1', tipoPasajero: 'Adulto', destino: 'Loja', metodoPago: 'TarjetaDebito', canal: 'AppAndroid', clase: 'Normal', boletos: 2 };

describe('Espías personalizados en pagos', () => {
  it('reintenta ante un tiempo agotado con una secuencia de respuestas', async () => {
    const autorizar = crearEspia('autorizar');
    let n = 0;
    autorizar.y.llamaFalso(() => (++n < 3 ? Promise.reject(tiempoAgotado()) : Promise.resolve({ estado: 'aprobado', id: 'T9' })));
    const r = await procesarPago({ idCompra: 'X', monto: 10, metodo: 'TarjetaCredito' }, { autorizar });
    expect(r).toEqual({ estado: 'aprobado', id: 'T9', intentos: 3 });
    expect(autorizar).toHaveBeenCalledTimes(3);
  });

  it('usa la misma clave de idempotencia en todos los reintentos', async () => {
    const autorizar = crearEspia('autorizar').y.rechaza(tiempoAgotado());
    await expectAsync(procesarPago({ idCompra: 'X', monto: 10, metodo: 'Transferencia' }, { autorizar }))
      .toBeRejectedWithError(ErrorPago, /no respondió/);
    const claves = new Set(autorizar.llamadas.map((l) => l.args[0].claveIdempotencia));
    expect(autorizar.vecesLlamado()).toBe(REINTENTOS + 1);
    expect([...claves]).toEqual(['compra-X']);
  });

  it('responde según los argumentos con reglas "cuando" y comparadores', async () => {
    const autorizar = crearEspia('autorizar').y.resuelve({ estado: 'aprobado', id: 'OK' });
    autorizar.cuando(contiene({ metodo: 'BilleteraMovil', monto: cualquiera(Number) })).resuelve({ estado: 'rechazado', id: 'NO' });
    const a = await procesarPago({ idCompra: '1', monto: 5, metodo: 'TarjetaDebito' }, { autorizar });
    const b = await procesarPago({ idCompra: '2', monto: 5, metodo: 'BilleteraMovil' }, { autorizar });
    expect([a.estado, b.estado]).toEqual(['aprobado', 'rechazado']);
  });

  it('un mock estricto detecta llamadas no esperadas (efectivo no debe ir a la pasarela)', async () => {
    const pasarela = mockEstricto('pasarela', ['autorizar']);
    const r = await procesarPago({ idCompra: '7', monto: 5, metodo: 'Efectivo' }, pasarela);
    expect(r.estado).toBe('pendiente_caja');
    expect(pasarela.autorizar).not.toHaveBeenCalled();
    expect(() => pasarela.reembolsar()).toThrowError(Error, /no tiene el método/);
  });

  it('no reintenta errores que no son temporales', async () => {
    const autorizar = crearEspia('autorizar').y.lanza(new Error('tarjeta bloqueada'));
    await expectAsync(procesarPago({ idCompra: '3', monto: 5, metodo: 'TarjetaCredito' }, { autorizar })).toBeRejectedWithError(ErrorPago);
    expect(autorizar).toHaveBeenCalledTimes(1);
  });
});

describe('Espías sobre módulos reales (spyOn) en la venta', () => {
  it('calcula la tarifa antes de cobrar y cobra el total calculado', async () => {
    const calcular = espiarEn(tarifas, 'calcularTotal').y.llamaOriginal();
    const autorizar = crearEspia('autorizar').y.resuelve({ estado: 'aprobado', id: 'V1' });
    const r = await vender(compra, [1, 2, 5], { autorizar });
    verificarOrden(calcular, autorizar);
    expect(autorizar).toHaveBeenCalledWith(contiene({ monto: 28, metodo: 'TarjetaDebito' }));
    expect(r.asientos).toEqual([3, 4]);
  });

  it('el espía se restaura solo al terminar la prueba anterior', () => {
    expect(tarifas.calcularTotal.esEspia).toSatisfy((x) => x === undefined, 'sin espía');
  });

  it('una venta rechazada no reserva asientos', async () => {
    const autorizar = crearEspia('autorizar').y.resuelve({ estado: 'rechazado' });
    const r = await vender(compra, [], { autorizar });
    expect(r).toEqual({ total: 28, asientos: [], estado: 'rechazado', intentos: 1 });
  });
});
