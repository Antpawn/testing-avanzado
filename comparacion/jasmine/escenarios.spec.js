'use strict';
// Enfoque 1 (Jasmine, implementación propia): prueba la lógica y la presentación sin navegador.
const tarifas = require('../../src/tarifas');
const app = require('../../web/app');

const total = (compra) => app.formatearTotal(tarifas.calcularTotal(compra));
const errores = (compra) => tarifas.validar(compra).join('. ');

describe('Escenarios con Jasmine', () => {
  it('S01 Adulto, Quito, débito', () => {
    expect(total({ tipoPasajero: 'Adulto', destino: 'Quito', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Normal', boletos: 1 })).toBe('$5.00');
  });
  it('S02 Adulto, Loja, crédito, Ejecutivo, 3 boletos', () => {
    expect(total({ tipoPasajero: 'Adulto', destino: 'Loja', metodoPago: 'TarjetaCredito', canal: 'AppAndroid', clase: 'Ejecutivo', boletos: 3 })).toBe('$63.50');
  });
  it('S03 Estudiante, Cuenca, transferencia', () => {
    expect(total({ tipoPasajero: 'Estudiante', destino: 'Cuenca', metodoPago: 'Transferencia', canal: 'WebFirefox', clase: 'Normal', boletos: 1 })).toBe('$7.20');
  });
  it('S04 Tercera edad, Manta, billetera, SemiCama', () => {
    expect(total({ tipoPasajero: 'TerceraEdad', destino: 'Manta', metodoPago: 'BilleteraMovil', canal: 'AppIOS', clase: 'SemiCama', boletos: 1 })).toBe('$6.88');
  });
  it('S05 Discapacidad, Guayaquil, Ejecutivo', () => {
    expect(total({ tipoPasajero: 'Discapacidad', destino: 'Guayaquil', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Ejecutivo', boletos: 1 })).toBe('$6.00');
  });
  it('S06 Menor en taquilla con efectivo', () => {
    expect(total({ tipoPasajero: 'Menor', destino: 'Quito', metodoPago: 'Efectivo', canal: 'Taquilla', clase: 'Normal', boletos: 1 })).toBe('$2.50');
  });
  it('S07 Error: efectivo fuera de taquilla', () => {
    expect(errores({ tipoPasajero: 'Adulto', destino: 'Manta', metodoPago: 'Efectivo', canal: 'WebChrome', clase: 'Normal', boletos: 1 })).toContain('efectivo');
  });
  it('S08 Error: menor fuera de taquilla', () => {
    expect(errores({ tipoPasajero: 'Menor', destino: 'Loja', metodoPago: 'TarjetaDebito', canal: 'AppIOS', clase: 'Normal', boletos: 1 })).toContain('menores');
  });
  it('S09 Error: descuento con varios boletos', () => {
    expect(errores({ tipoPasajero: 'Estudiante', destino: 'Quito', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Normal', boletos: 3 })).toContain('un boleto');
  });
  it('S10 Adulto, Guayaquil, crédito, 5 boletos', () => {
    expect(total({ tipoPasajero: 'Adulto', destino: 'Guayaquil', metodoPago: 'TarjetaCredito', canal: 'WebFirefox', clase: 'SemiCama', boletos: 5 })).toBe('$50.50');
  });
  it('S11 Recalcular al cambiar el destino', () => {
    const compra = { tipoPasajero: 'Adulto', destino: 'Quito', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Normal', boletos: 2 };
    expect(total(compra)).toBe('$10.00');
    expect(total({ ...compra, destino: 'Loja' })).toBe('$28.00');
  });
  it('S12 Compra completa con confirmación', () => {
    expect(total({ tipoPasajero: 'Adulto', destino: 'Cuenca', metodoPago: 'TarjetaDebito', canal: 'AppAndroid', clase: 'Normal', boletos: 2 })).toBe('$18.00');
    expect(app.mensajeConfirmacion(2)).toBe('Compra confirmada: 2 boletos');
  });
});
