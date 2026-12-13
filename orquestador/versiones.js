'use strict';
/**
 * Historial simulado de 6 versiones (releases) del módulo de tarifas con fallas sembradas.
 * Cada falla se activa con una combinación de 1 a 3 valores (interacciones), como las regresiones reales.
 * Las fallas tienden a repetirse en las mismas zonas (pagos con tarjeta, descuentos y app iOS),
 * que es el patrón que el modelo de predicción debe aprender.
 * Esto es una simulación declarada: las versiones no son de un sistema en producción.
 */
const { calcularTotal } = require('../src/tarifas');

const F = (id, descripcion, cuando, efecto) => ({ id, descripcion, cuando, efecto });
const VERSIONES = [
  { version: 'v1.1', fallas: [
    F('v1.1-a', 'Recargo de crédito sumado por cada boleto', (c) => c.metodoPago === 'TarjetaCredito' && c.boletos > 1, (t, c) => t + 0.5 * (c.boletos - 1)),
    F('v1.1-b', 'Descuento de estudiante no aplica en Ejecutivo', (c) => c.tipoPasajero === 'Estudiante' && c.clase === 'Ejecutivo', (t) => t / 0.8),
  ] },
  { version: 'v1.2', fallas: [
    F('v1.2-a', 'Redondeo hacia abajo en tercera edad SemiCama', (c) => c.tipoPasajero === 'TerceraEdad' && c.clase === 'SemiCama', (t) => Math.floor(t * 10) / 10),
    F('v1.2-b', 'Sin recargo de crédito en la app iOS', (c) => c.metodoPago === 'TarjetaCredito' && c.canal === 'AppIOS', (t) => t - 0.5),
  ] },
  { version: 'v1.3', fallas: [
    F('v1.3-a', 'Billetera móvil rechazada en Firefox', (c) => c.metodoPago === 'BilleteraMovil' && c.canal === 'WebFirefox', () => { throw new Error('método no disponible'); }),
    F('v1.3-b', 'Descuento por discapacidad de 40 % a Loja', (c) => c.tipoPasajero === 'Discapacidad' && c.destino === 'Loja', (t) => t * 1.2),
    F('v1.3-c', 'Crédito en Ejecutivo cobra 1,00 de recargo', (c) => c.metodoPago === 'TarjetaCredito' && c.clase === 'Ejecutivo', (t) => t + 0.5),
  ] },
  { version: 'v1.4', fallas: [
    F('v1.4-a', 'Estudiante con crédito pierde el descuento', (c) => c.tipoPasajero === 'Estudiante' && c.metodoPago === 'TarjetaCredito', (t) => (t - 0.5) / 0.8 + 0.5),
    F('v1.4-b', 'Transferencia desde iOS duplica el cobro de 5 boletos', (c) => c.metodoPago === 'Transferencia' && c.canal === 'AppIOS' && c.boletos === 5, (t) => t * 2),
  ] },
  { version: 'v1.5', fallas: [
    F('v1.5-a', 'Tercera edad en Ejecutivo a Cuenca sin descuento', (c) => c.tipoPasajero === 'TerceraEdad' && c.clase === 'Ejecutivo' && c.destino === 'Cuenca', (t) => t * 2),
    F('v1.5-b', 'Billetera móvil en iOS falla con 3 boletos', (c) => c.metodoPago === 'BilleteraMovil' && c.canal === 'AppIOS' && c.boletos === 3, () => { throw new Error('error de red'); }),
    F('v1.5-c', 'Crédito en Manta redondea mal', (c) => c.metodoPago === 'TarjetaCredito' && c.destino === 'Manta', (t) => t + 0.01),
  ] },
  { version: 'v1.6', fallas: [
    F('v1.6-a', 'Débito en app Android SemiCama sin factor de clase', (c) => c.metodoPago === 'TarjetaDebito' && c.canal === 'AppAndroid' && c.clase === 'SemiCama', (t) => t / 1.25),
    F('v1.6-b', 'Crédito con 5 boletos aplica descuento indebido', (c) => c.metodoPago === 'TarjetaCredito' && c.boletos === 5, (t) => t * 0.9),
    F('v1.6-c', 'Discapacidad desde iOS rechazada', (c) => c.tipoPasajero === 'Discapacidad' && c.canal === 'AppIOS', () => { throw new Error('validación'); }),
  ] },
];

/** Ejecuta un caso contra una versión: devuelve el total o lanza el error de la versión. */
function ejecutarEnVersion(version, caso) {
  let total = calcularTotal(caso);
  for (const f of version.fallas) if (f.cuando(caso)) total = Math.round(f.efecto(total, caso) * 100) / 100;
  return total;
}
/** Fallas que revela un caso (para medir APFD con la identidad de cada falla). */
const fallasReveladas = (version, caso) => version.fallas.filter((f) => f.cuando(caso)).map((f) => f.id);

module.exports = { VERSIONES, ejecutarEnVersion, fallasReveladas };
