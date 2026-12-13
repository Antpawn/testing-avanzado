'use strict';
// Pruebas unitarias de los módulos que usan la búsqueda binaria (tarifas, reservas, pagos y venta).
const tarifas = require('../src/tarifas');
const { asignarAsientos, estaOcupado } = require('../src/reservas');
const { procesarPago, ErrorPago, crearClave } = require('../src/pagos');
const { vender } = require('../src/venta');

const base = { tipoPasajero: 'Adulto', destino: 'Quito', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Normal', boletos: 1 };
const conCambio = (c) => ({ ...base, ...c });

describe('Tarifas', () => {
  it('calcula la tarifa base de un adulto', () => expect(tarifas.calcularTotal(base)).toBe(5));
  it('multiplica por boletos y clase', () => expect(tarifas.calcularTotal(conCambio({ boletos: 3, clase: 'Ejecutivo', destino: 'Loja' }))).toBe(63));
  it('aplica el descuento de estudiante (20 %)', () => expect(tarifas.calcularTotal(conCambio({ tipoPasajero: 'Estudiante', destino: 'Cuenca' }))).toBeCloseTo(7.2, 2));
  it('aplica el descuento de tercera edad (50 %)', () => expect(tarifas.calcularTotal(conCambio({ tipoPasajero: 'TerceraEdad', destino: 'Manta', clase: 'SemiCama' }))).toBeCloseTo(6.88, 2));
  it('suma 0,50 de recargo con tarjeta de crédito', () => expect(tarifas.calcularTotal(conCambio({ metodoPago: 'TarjetaCredito' }))).toBeCloseTo(5.5, 2));
  it('no aplica recargo a otros métodos', () => {
    for (const m of ['TarjetaDebito', 'Transferencia', 'BilleteraMovil']) expect(tarifas.calcularTotal(conCambio({ metodoPago: m }))).toBe(5);
  });
  it('acepta efectivo solo en taquilla', () => {
    expect(tarifas.calcularTotal(conCambio({ metodoPago: 'Efectivo', canal: 'Taquilla' }))).toBe(5);
    expect(() => tarifas.calcularTotal(conCambio({ metodoPago: 'Efectivo' }))).toThrowError(RangeError, /efectivo/);
  });
  it('los menores compran solo en taquilla', () => {
    expect(tarifas.calcularTotal(conCambio({ tipoPasajero: 'Menor', canal: 'Taquilla' }))).toBe(2.5);
    expect(() => tarifas.calcularTotal(conCambio({ tipoPasajero: 'Menor' }))).toThrowError(RangeError, /menores/);
  });
  it('las tarifas con descuento son de un boleto', () => {
    expect(() => tarifas.calcularTotal(conCambio({ tipoPasajero: 'Discapacidad', boletos: 2 }))).toThrowError(RangeError, /un boleto/);
  });
  it('valida los límites de boletos', () => {
    expect(tarifas.calcularTotal(conCambio({ boletos: 5 }))).toBe(25);
    for (const b of [0, 6, 1.5, '2']) expect(tarifas.validar(conCambio({ boletos: b }))).toContain('Boletos debe ser un entero entre 1 y 5');
  });
  it('reporta cada campo inválido', () => {
    expect(tarifas.validar({ tipoPasajero: 'X', destino: 'Y', metodoPago: 'Z', canal: 'W', clase: 'V', boletos: 1 })).toHaveSize(5);
    expect(tarifas.validar(null)).toEqual(['La compra debe ser un objeto']);
    expect(tarifas.validar(base)).toEqual([]);
  });
  it('redondea a dos decimales', () => {
    expect(tarifas.redondear(1.005)).toBeCloseTo(1.01, 5);
    expect(tarifas.redondear(2.344)).toBeCloseTo(2.34, 5);
  });
});

describe('Reservas', () => {
  it('detecta asientos ocupados con búsqueda binaria', () => {
    expect(estaOcupado([2, 4, 9], 4)).toBeTrue();
    expect(estaOcupado([2, 4, 9], 5)).toBeFalse();
  });
  it('asigna los primeros asientos contiguos libres', () => expect(asignarAsientos([1, 2, 5], 2)).toEqual([3, 4]));
  it('salta huecos que no alcanzan', () => expect(asignarAsientos([1, 3, 4], 3)).toEqual([5, 6, 7]));
  it('ordena la lista de ocupados antes de buscar', () => expect(asignarAsientos([5, 2, 1], 2)).toEqual([3, 4]));
  it('usa asientos sueltos si no hay bloque contiguo', () => {
    const ocupados = Array.from({ length: 24 }, (_, i) => i + 1).filter((n) => n % 2 === 0);
    expect(asignarAsientos(ocupados, 2, 'Ejecutivo')).toEqual([1, 3]);
  });
  it('respeta la capacidad de cada clase', () => {
    expect(() => asignarAsientos([], 25, 'Ejecutivo')).toThrowError(RangeError, /suficientes/);
    expect(asignarAsientos([], 24, 'Ejecutivo')).toHaveSize(24);
    expect(asignarAsientos([], 32, 'SemiCama')[31]).toBe(32);
    expect(asignarAsientos([], 40)[39]).toBe(40);
  });
  it('valida los parámetros', () => {
    expect(() => asignarAsientos('1,2', 1)).toThrowError(TypeError);
    expect(() => asignarAsientos([], 0)).toThrowError(RangeError);
    expect(() => asignarAsientos([], 1.5)).toThrowError(RangeError);
    expect(() => asignarAsientos([], 1, 'Cama')).toThrowError(RangeError, /Clase/);
  });
});

describe('Pagos', () => {
  const pasarela = (estado) => ({ autorizar: jasmine.createSpy('autorizar').and.resolveTo({ estado, id: 'T1' }) });
  const datos = { idCompra: 'C1', monto: 10, metodo: 'TarjetaCredito' };
  it('aprueba un pago válido', async () => expect(await procesarPago(datos, pasarela('aprobado'))).toEqual({ estado: 'aprobado', id: 'T1', intentos: 1 }));
  it('informa un rechazo', async () => expect((await procesarPago(datos, pasarela('rechazado'))).estado).toBe('rechazado'));
  it('deja el efectivo pendiente de caja sin llamar a la pasarela', async () => {
    const p = pasarela('aprobado');
    expect(await procesarPago({ ...datos, metodo: 'Efectivo' }, p)).toEqual({ estado: 'pendiente_caja', id: null, intentos: 0 });
    expect(p.autorizar).not.toHaveBeenCalled();
  });
  it('rechaza datos inválidos', async () => {
    for (const d of [null, { ...datos, idCompra: '' }, { ...datos, monto: 0 }, { ...datos, monto: Infinity }, { ...datos, metodo: 'Cheque' }]) {
      await expectAsync(procesarPago(d, pasarela('aprobado'))).toBeRejectedWithError(ErrorPago);
    }
  });
  it('reintenta dos veces ante tiempo agotado y luego falla', async () => {
    const p = { autorizar: jasmine.createSpy().and.rejectWith(Object.assign(new Error(), { codigo: 'TIEMPO_AGOTADO' })) };
    await expectAsync(procesarPago(datos, p)).toBeRejectedWithError(ErrorPago, 'La pasarela no respondió');
    expect(p.autorizar).toHaveBeenCalledTimes(3);
  });
  it('rechaza respuestas desconocidas', async () => {
    await expectAsync(procesarPago(datos, pasarela('quizas'))).toBeRejectedWithError(ErrorPago, /desconocida/);
  });
  it('construye la clave de idempotencia', () => expect(crearClave('Z')).toBe('compra-Z'));
});

describe('Venta (integración de módulos)', () => {
  const pasarela = { autorizar: async () => ({ estado: 'aprobado', id: 'V' }) };
  it('vende y reserva asientos', async () => {
    const r = await vender({ ...base, id: 'V1', boletos: 2 }, [1], pasarela);
    expect(r).toEqual({ total: 10, asientos: [2, 3], estado: 'aprobado', intentos: 1 });
  });
  it('confirma ventas en efectivo en taquilla', async () => {
    const r = await vender({ ...base, id: 'V2', metodoPago: 'Efectivo', canal: 'Taquilla' }, [], pasarela);
    expect(r.asientos).toEqual([1]);
  });
  it('no cobra si la compra es inválida', async () => {
    const p = { autorizar: jasmine.createSpy() };
    await expectAsync(vender({ ...base, id: 'V3', boletos: 9 }, [], p)).toBeRejectedWithError(RangeError);
    expect(p.autorizar).not.toHaveBeenCalled();
  });
});
