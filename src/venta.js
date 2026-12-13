'use strict';
/** Flujo completo de venta: calcula tarifa, reserva asientos y cobra. Integra los demás módulos. */
const tarifas = require('./tarifas');
const { asignarAsientos } = require('./reservas');
const { procesarPago } = require('./pagos');

async function vender(compra, ocupados, pasarela) {
  const total = tarifas.calcularTotal(compra);
  const asientos = asignarAsientos(ocupados, compra.boletos, compra.clase);
  const pago = await procesarPago({ idCompra: compra.id, monto: total, metodo: compra.metodoPago }, pasarela);
  const confirmada = pago.estado === 'aprobado' || pago.estado === 'pendiente_caja';
  return { total, asientos: confirmada ? asientos : [], estado: pago.estado, intentos: pago.intentos };
}

module.exports = { vender };
