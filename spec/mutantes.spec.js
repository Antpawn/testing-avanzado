'use strict';
// Pruebas agregadas después de analizar los mutantes sobrevivientes de la primera ejecución de Stryker.
const tarifas = require('../src/tarifas');
const { asignarAsientos } = require('../src/reservas');
const { procesarPago, METODOS_ELECTRONICOS } = require('../src/pagos');
const { vender } = require('../src/venta');
const { busquedaBinaria } = require('../src/busqueda');

const base = { tipoPasajero: 'Adulto', destino: 'Quito', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Normal', boletos: 1 };
const errorDe = async (p) => { try { await p; } catch (e) { return e; } return null; };

describe('Mutantes sobrevivientes: mensajes de error', () => {
  it('busqueda informa la causa exacta', () => {
    expect(() => busquedaBinaria(null, 1)).toThrowError(TypeError, 'Error: El primer parámetro debe ser una lista/arreglo.');
    expect(() => busquedaBinaria([], '1')).toThrowError(TypeError, 'Error: El valor a buscar tiene que ser un número válido.');
  });
  it('tarifas devuelve un mensaje por cada campo inválido', () => {
    expect(tarifas.validar({ ...base, tipoPasajero: 'X' })).toEqual(['Tipo de pasajero no válido']);
    expect(tarifas.validar({ ...base, destino: 'X' })).toEqual(['Destino no válido']);
    expect(tarifas.validar({ ...base, metodoPago: 'X' })).toEqual(['Método de pago no válido']);
    expect(tarifas.validar({ ...base, canal: 'X' })).toEqual(['Canal no válido']);
    expect(tarifas.validar({ ...base, clase: 'X' })).toEqual(['Clase no válida']);
    expect(tarifas.validar('texto')).toEqual(['La compra debe ser un objeto']);
    expect(() => tarifas.calcularTotal({ ...base, destino: 'X', clase: 'Y' })).toThrowError(RangeError, 'Destino no válido; Clase no válida');
  });
  it('reservas informa la causa exacta', () => {
    expect(() => asignarAsientos(1, 1)).toThrowError(TypeError, 'ocupados debe ser un arreglo');
    expect(() => asignarAsientos([], -1)).toThrowError(RangeError, 'cantidad debe ser un entero positivo');
  });
  it('pagos usa ErrorPago con mensaje y código', async () => {
    const casos = [[null, 'Faltan los datos del pago'], ['texto', 'Faltan los datos del pago'], [{ idCompra: 5, monto: 1, metodo: 'Transferencia' }, 'Falta el identificador de compra'],
      [{ idCompra: 'A', monto: -1, metodo: 'Transferencia' }, 'El monto debe ser un número mayor que cero'], [{ idCompra: 'A', monto: 1, metodo: 'Cheque' }, 'Método no soportado']];
    for (const [datos, mensaje] of casos) {
      const e = await errorDe(procesarPago(datos, {}));
      expect([e.name, e.message, e.codigo]).toEqual(['ErrorPago', mensaje, 'DATOS']);
    }
  });
});

describe('Mutantes sobrevivientes: comportamiento', () => {
  it('acepta todos los canales y métodos electrónicos declarados', () => {
    for (const canal of tarifas.CANALES) expect(tarifas.calcularTotal({ ...base, canal })).toBe(5);
    expect(METODOS_ELECTRONICOS).toEqual(['TarjetaCredito', 'TarjetaDebito', 'Transferencia', 'BilleteraMovil']);
    expect(tarifas.CANALES).toEqual(['AppAndroid', 'AppIOS', 'WebChrome', 'WebFirefox', 'Taquilla']);
  });
  it('encuentra el único bloque contiguo al final de los asientos libres', () => {
    const ocupados = Array.from({ length: 40 }, (_, i) => i + 1).filter((n) => ![1, 39, 40].includes(n));
    expect(asignarAsientos(ocupados, 2)).toEqual([39, 40]);
  });
  it('un rechazo devuelve el identificador de la pasarela o null', async () => {
    const p = (r) => ({ autorizar: async () => r });
    expect(await procesarPago({ idCompra: 'A', monto: 1, metodo: 'TarjetaDebito' }, p({ estado: 'rechazado', id: 'R7' }))).toEqual({ estado: 'rechazado', id: 'R7', intentos: 1 });
    expect(await procesarPago({ idCompra: 'A', monto: 1, metodo: 'TarjetaDebito' }, p({ estado: 'rechazado' }))).toEqual({ estado: 'rechazado', id: null, intentos: 1 });
  });
  it('no reintenta un error que no es temporal y lo traduce a error de pasarela', async () => {
    const autorizar = jasmine.createSpy('autorizar').and.rejectWith(new Error('tarjeta bloqueada'));
    const e = await errorDe(procesarPago({ idCompra: 'A', monto: 1, metodo: 'TarjetaDebito' }, { autorizar }));
    expect([e.message, e.codigo]).toEqual(['La pasarela no respondió', 'PASARELA']);
    expect(autorizar).toHaveBeenCalledTimes(1);
  });
  it('una respuesta desconocida no se reintenta', async () => {
    const autorizar = jasmine.createSpy('autorizar').and.resolveTo({ estado: 'quizas' });
    const e = await errorDe(procesarPago({ idCompra: 'A', monto: 1, metodo: 'TarjetaDebito' }, { autorizar }));
    expect([e.message, e.codigo]).toEqual(['Respuesta desconocida de la pasarela', 'PASARELA']);
    expect(autorizar).toHaveBeenCalledTimes(1);
  });
  it('una venta rechazada no reserva asientos', async () => {
    const r = await vender({ ...base, id: 'Z' }, [], { autorizar: async () => ({ estado: 'rechazado' }) });
    expect(r).toEqual({ total: 5, asientos: [], estado: 'rechazado', intentos: 1 });
  });
});
