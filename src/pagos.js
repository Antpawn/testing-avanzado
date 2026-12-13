'use strict';
/**
 * Cobro mediante una pasarela externa inyectada (no se guarda ningún dato de tarjeta).
 * La pasarela debe ofrecer: autorizar({ monto, metodo, claveIdempotencia }) -> Promise<{ estado, id }>.
 */
const METODOS_ELECTRONICOS = ['TarjetaCredito', 'TarjetaDebito', 'Transferencia', 'BilleteraMovil'];
const REINTENTOS = 2;

class ErrorPago extends Error {
  constructor(mensaje, codigo) {
    super(mensaje);
    this.name = 'ErrorPago';
    this.codigo = codigo;
  }
}

function crearClave(idCompra) {
  return `compra-${idCompra}`;
}

async function procesarPago(datos, pasarela) {
  if (!datos || typeof datos !== 'object') throw new ErrorPago('Faltan los datos del pago', 'DATOS');
  const { idCompra, monto, metodo } = datos;
  if (typeof idCompra !== 'string' || idCompra.length === 0) throw new ErrorPago('Falta el identificador de compra', 'DATOS');
  if (!Number.isFinite(monto) || monto <= 0) throw new ErrorPago('El monto debe ser un número mayor que cero', 'DATOS');
  if (metodo === 'Efectivo') return { estado: 'pendiente_caja', id: null, intentos: 0 };
  if (!METODOS_ELECTRONICOS.includes(metodo)) throw new ErrorPago('Método no soportado', 'DATOS');

  const claveIdempotencia = crearClave(idCompra);
  let intentos = 0;
  for (;;) {
    intentos++;
    try {
      const r = await pasarela.autorizar({ monto, metodo, claveIdempotencia });
      if (r.estado === 'aprobado') return { estado: 'aprobado', id: r.id, intentos };
      if (r.estado === 'rechazado') return { estado: 'rechazado', id: r.id || null, intentos };
      throw new ErrorPago('Respuesta desconocida de la pasarela', 'PASARELA');
    } catch (e) {
      const temporal = e && e.codigo === 'TIEMPO_AGOTADO';
      if (!temporal || intentos > REINTENTOS) {
        if (e instanceof ErrorPago) throw e;
        throw new ErrorPago('La pasarela no respondió', 'PASARELA');
      }
    }
  }
}

module.exports = { procesarPago, ErrorPago, crearClave, REINTENTOS, METODOS_ELECTRONICOS };
