'use strict';
/** Pasarela de pruebas (sandbox) que hace de proveedor para verificar el pacto pagos → pasarela. */
let n = 0;
async function autorizar({ monto, metodo, claveIdempotencia }) {
  if (!claveIdempotencia) throw Object.assign(new Error('Falta clave'), { codigo: 'DATOS' });
  if (metodo === 'Transferencia' && monto < 2) throw Object.assign(new Error('timeout'), { codigo: 'TIEMPO_AGOTADO' });
  n++;
  return { estado: monto > 5000 ? 'rechazado' : 'aprobado', id: `TX-${String(n).padStart(3, '0')}` };
}
module.exports = { autorizar };
