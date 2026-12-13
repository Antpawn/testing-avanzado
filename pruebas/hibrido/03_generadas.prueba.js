'use strict';
// Generación automática de pruebas basada en las firmas de tipos de cada función pública.
const { describe } = require('../../framework/hibrido');
const { generarPruebas } = require('../../framework/generador');
const firmas = require('../../contratos/firmas');
const modulos = {
  busqueda: require('../../src/busqueda'), tarifas: require('../../src/tarifas'), reservas: require('../../src/reservas'),
  pagos: require('../../src/pagos'), venta: require('../../src/venta'),
};

for (const [clave, firma] of Object.entries(firmas)) {
  const [modulo, funcion] = clave.split('.');
  describe(`Generadas por tipos: ${clave}`, () => generarPruebas(modulos[modulo][funcion], firma, { semilla: 42 }));
}
