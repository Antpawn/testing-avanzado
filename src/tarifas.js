'use strict';
/**
 * Cálculo del valor a pagar por la compra de boletos de bus.
 * Mismo modelo de parámetros usado en la tarea de pruebas combinatorias (PICT).
 * Funciona en Node (require) y en el navegador (window.Tarifas).
 */
(function (raiz) {
  const TARIFA = { Quito: 5, Guayaquil: 8, Cuenca: 9, Loja: 14, Manta: 11 };
  const CLASE = { Normal: 1, SemiCama: 1.25, Ejecutivo: 1.5 };
  const DESCUENTO = { Adulto: 0, Estudiante: 0.2, TerceraEdad: 0.5, Discapacidad: 0.5, Menor: 0.5 };
  const METODOS = ['TarjetaCredito', 'TarjetaDebito', 'Transferencia', 'BilleteraMovil', 'Efectivo'];
  const CANALES = ['AppAndroid', 'AppIOS', 'WebChrome', 'WebFirefox', 'Taquilla'];
  const RECARGO_CREDITO = 0.5;

  function redondear(valor) {
    return Math.round((valor + Number.EPSILON) * 100) / 100;
  }

  /** Devuelve la lista de errores de una compra; vacía si es válida. */
  function validar(c) {
    const errores = [];
    if (!c || typeof c !== 'object') return ['La compra debe ser un objeto'];
    if (!(c.tipoPasajero in DESCUENTO)) errores.push('Tipo de pasajero no válido');
    if (!(c.destino in TARIFA)) errores.push('Destino no válido');
    if (!METODOS.includes(c.metodoPago)) errores.push('Método de pago no válido');
    if (!CANALES.includes(c.canal)) errores.push('Canal no válido');
    if (!(c.clase in CLASE)) errores.push('Clase no válida');
    if (!Number.isInteger(c.boletos) || c.boletos < 1 || c.boletos > 5) errores.push('Boletos debe ser un entero entre 1 y 5');
    if (c.metodoPago === 'Efectivo' && c.canal !== 'Taquilla') errores.push('El efectivo solo se acepta en taquilla');
    if (c.tipoPasajero === 'Menor' && c.canal !== 'Taquilla') errores.push('Los menores compran solo en taquilla');
    if (c.tipoPasajero !== 'Adulto' && c.boletos !== 1) errores.push('Las tarifas con descuento son de un boleto por compra');
    return errores;
  }

  /** Total en USD con dos decimales. Lanza RangeError si la compra no es válida. */
  function calcularTotal(c) {
    const errores = validar(c);
    if (errores.length) throw new RangeError(errores.join('; '));
    const base = c.boletos * TARIFA[c.destino] * CLASE[c.clase] * (1 - DESCUENTO[c.tipoPasajero]);
    const recargo = c.metodoPago === 'TarjetaCredito' ? RECARGO_CREDITO : 0;
    return redondear(base + recargo);
  }

  const api = { calcularTotal, validar, redondear, TARIFA, CLASE, DESCUENTO, METODOS, CANALES, RECARGO_CREDITO };
  // Stryker disable next-line all: envoltura de carga (Node o navegador); no forma parte de la lógica de negocio
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Tarifas = api;
  // Stryker disable next-line all: envoltura de carga
})(typeof window !== 'undefined' ? window : globalThis);
