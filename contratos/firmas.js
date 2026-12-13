'use strict';
/**
 * Firmas (contratos de interfaz) de las funciones públicas del sistema.
 * Las usan: el generador de pruebas por tipos, la integración automática y las pruebas de contrato.
 */
const tarifas = require('../src/tarifas');
const { CAPACIDAD } = require('../src/reservas');
const { ErrorPago } = require('../src/pagos');

const enumDe = (valores) => ({ tipo: 'enum', valores });
const pasarelaFalsa = () => ({ autorizar: async () => ({ estado: 'aprobado', id: 'TX-1' }) });
const compraCampos = {
  tipoPasajero: enumDe(Object.keys(tarifas.DESCUENTO)),
  destino: enumDe(Object.keys(tarifas.TARIFA)),
  metodoPago: enumDe(tarifas.METODOS),
  canal: enumDe(tarifas.CANALES),
  clase: enumDe(Object.keys(tarifas.CLASE)),
  boletos: { tipo: 'entero', min: 1, max: 5 },
};
const dosDecimales = (x) => Math.abs(Math.round(x * 100) - x * 100) < 1e-6;

module.exports = {
  'busqueda.busquedaBinaria': {
    nombre: 'busquedaBinaria',
    parametros: [
      { nombre: 'lista', tipo: 'arreglo', ordenado: true, elementos: { tipo: 'numero', finito: true } },
      { nombre: 'valor', tipo: 'numero', finito: true },
    ],
    errores: [TypeError],
    post: (r, [lista, valor]) => Number.isInteger(r) && (r === -1 ? !lista.includes(valor) : lista[r] === valor),
  },
  'tarifas.calcularTotal': {
    nombre: 'calcularTotal',
    parametros: [{ nombre: 'compra', tipo: 'objeto', campos: compraCampos }],
    restriccion: (c) => tarifas.validar(c).length === 0,
    errores: [RangeError],
    post: (r) => typeof r === 'number' && r > 0 && dosDecimales(r),
  },
  'reservas.asignarAsientos': {
    nombre: 'asignarAsientos',
    parametros: [
      { nombre: 'ocupados', tipo: 'arreglo', unicos: true, ordenado: true, maxLargo: 30, elementos: { tipo: 'entero', min: 1, max: 40 } },
      { nombre: 'cantidad', tipo: 'entero', min: 1, max: 40 },
      { nombre: 'clase', opcional: true, ...enumDe(Object.keys(CAPACIDAD)) },
    ],
    errores: [TypeError, RangeError],
    erroresPermitidos: [{ tipo: RangeError, mensaje: /No hay asientos suficientes/ }],
    post: (r, [ocupados, cantidad, clase]) => r.length === cantidad && new Set(r).size === cantidad &&
      r.every((n) => n >= 1 && n <= CAPACIDAD[clase] && !ocupados.includes(n)),
  },
  'pagos.procesarPago': {
    nombre: 'procesarPago',
    parametros: [
      { nombre: 'datos', tipo: 'objeto', campos: {
        idCompra: { tipo: 'texto', minLargo: 1 },
        monto: { tipo: 'numero', min: 0.01, finito: true },
        metodo: enumDe(tarifas.METODOS),
      } },
      { nombre: 'pasarela', tipo: 'servicio', metodos: ['autorizar'], crearFalso: pasarelaFalsa },
    ],
    errores: [ErrorPago],
    post: (r) => ['aprobado', 'rechazado', 'pendiente_caja'].includes(r.estado),
  },
  'venta.vender': {
    nombre: 'vender',
    parametros: [
      { nombre: 'compra', tipo: 'objeto', campos: { ...compraCampos, id: { tipo: 'texto', minLargo: 1 } } },
      { nombre: 'ocupados', tipo: 'arreglo', unicos: true, ordenado: true, maxLargo: 20, elementos: { tipo: 'entero', min: 1, max: 40 } },
      { nombre: 'pasarela', tipo: 'servicio', metodos: ['autorizar'], crearFalso: pasarelaFalsa },
    ],
    restriccion: (c) => tarifas.validar(c).length === 0,
    errores: [RangeError, TypeError, ErrorPago],
    erroresPermitidos: [{ tipo: RangeError, mensaje: /No hay asientos suficientes/ }],
    post: (r, [c]) => r.total > 0 && (r.estado !== 'aprobado' || r.asientos.length === c.boletos),
  },
};
