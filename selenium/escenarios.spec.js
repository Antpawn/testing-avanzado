'use strict';
// Enfoque 3 (Selenium WebDriver, híbrido): pruebas de extremo a extremo en Chrome, escritas en código.
const { crearNavegador, urlApp } = require('./navegador');
const { PaginaVenta } = require('./pagina');

describe('Escenarios con Selenium WebDriver', () => {
  let driver, pagina;
  beforeAll(async () => { driver = await crearNavegador(); pagina = new PaginaVenta(driver); }, 30000);
  afterAll(async () => { if (driver) await driver.quit(); });
  beforeEach(async () => { await pagina.abrir(urlApp()); });

  it('S01 Adulto, Quito, débito', async () => {
    await pagina.llenar({ tipoPasajero: 'Adulto', destino: 'Quito', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Normal', boletos: 1 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$5.00');
    expect(await pagina.habilitado('comprar')).toBeTrue();
  });
  it('S02 Adulto, Loja, crédito, Ejecutivo, 3 boletos', async () => {
    await pagina.llenar({ tipoPasajero: 'Adulto', destino: 'Loja', metodoPago: 'TarjetaCredito', canal: 'AppAndroid', clase: 'Ejecutivo', boletos: 3 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$63.50');
  });
  it('S03 Estudiante, Cuenca, transferencia', async () => {
    await pagina.llenar({ tipoPasajero: 'Estudiante', destino: 'Cuenca', metodoPago: 'Transferencia', canal: 'WebFirefox', clase: 'Normal', boletos: 1 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$7.20');
  });
  it('S04 Tercera edad, Manta, billetera, SemiCama', async () => {
    await pagina.llenar({ tipoPasajero: 'TerceraEdad', destino: 'Manta', metodoPago: 'BilleteraMovil', canal: 'AppIOS', clase: 'SemiCama', boletos: 1 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$6.88');
  });
  it('S05 Discapacidad, Guayaquil, Ejecutivo', async () => {
    await pagina.llenar({ tipoPasajero: 'Discapacidad', destino: 'Guayaquil', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Ejecutivo', boletos: 1 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$6.00');
  });
  it('S06 Menor en taquilla con efectivo', async () => {
    await pagina.llenar({ tipoPasajero: 'Menor', destino: 'Quito', metodoPago: 'Efectivo', canal: 'Taquilla', clase: 'Normal', boletos: 1 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$2.50');
  });
  it('S07 Error: efectivo fuera de taquilla', async () => {
    await pagina.llenar({ tipoPasajero: 'Adulto', destino: 'Manta', metodoPago: 'Efectivo', canal: 'WebChrome', clase: 'Normal', boletos: 1 });
    await pagina.calcular();
    expect(await pagina.visible('errores')).toBeTrue();
    expect(await pagina.texto('errores')).toContain('efectivo');
  });
  it('S08 Error: menor fuera de taquilla', async () => {
    await pagina.llenar({ tipoPasajero: 'Menor', destino: 'Loja', metodoPago: 'TarjetaDebito', canal: 'AppIOS', clase: 'Normal', boletos: 1 });
    await pagina.calcular();
    expect(await pagina.visible('errores')).toBeTrue();
    expect(await pagina.texto('errores')).toContain('menores');
  });
  it('S09 Error: descuento con varios boletos', async () => {
    await pagina.llenar({ tipoPasajero: 'Estudiante', destino: 'Quito', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Normal', boletos: 3 });
    await pagina.calcular();
    expect(await pagina.visible('errores')).toBeTrue();
    expect(await pagina.texto('errores')).toContain('un boleto');
  });
  it('S10 Adulto, Guayaquil, crédito, 5 boletos', async () => {
    await pagina.llenar({ tipoPasajero: 'Adulto', destino: 'Guayaquil', metodoPago: 'TarjetaCredito', canal: 'WebFirefox', clase: 'SemiCama', boletos: 5 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$50.50');
  });
  it('S11 Recalcular al cambiar el destino', async () => {
    await pagina.llenar({ tipoPasajero: 'Adulto', destino: 'Quito', metodoPago: 'TarjetaDebito', canal: 'WebChrome', clase: 'Normal', boletos: 2 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$10.00');
    await pagina.seleccionar('destino', 'Loja');
    expect(await pagina.texto('total')).toBe('—');
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$28.00');
  });
  it('S12 Compra completa con confirmación', async () => {
    await pagina.llenar({ tipoPasajero: 'Adulto', destino: 'Cuenca', metodoPago: 'TarjetaDebito', canal: 'AppAndroid', clase: 'Normal', boletos: 2 });
    await pagina.calcular();
    expect(await pagina.texto('total')).toBe('$18.00');
    await pagina.comprar();
    expect(await pagina.texto('mensaje')).toBe('Compra confirmada: 2 boletos');
  });
});
