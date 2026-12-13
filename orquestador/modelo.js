'use strict';
/**
 * Modelo combinatorio de la venta de boletos (mismo modelo de la tarea con PICT), con información de riesgo.
 * probabilidad: propensión a fallas del valor (1 = baja … 5 = alta), según cambios recientes y complejidad del código que activa.
 * impacto: consecuencia de una falla en ese valor para el negocio (1 = baja … 5 = alta).
 */
const PARAMETROS = {
  tipoPasajero: ['Adulto', 'Estudiante', 'TerceraEdad', 'Discapacidad', 'Menor'],
  destino: ['Quito', 'Guayaquil', 'Cuenca', 'Loja', 'Manta'],
  metodoPago: ['TarjetaCredito', 'TarjetaDebito', 'Transferencia', 'BilleteraMovil', 'Efectivo'],
  canal: ['AppAndroid', 'AppIOS', 'WebChrome', 'WebFirefox', 'Taquilla'],
  clase: ['Normal', 'SemiCama', 'Ejecutivo'],
  boletos: [1, 3, 5],
};

/** Restricciones del dominio; con valores aún no asignados (undefined) solo se evalúa lo que ya se conoce. */
function valido(c) {
  if (c.metodoPago === 'Efectivo' && c.canal !== undefined && c.canal !== 'Taquilla') return false;
  if (c.tipoPasajero === 'Menor' && c.canal !== undefined && c.canal !== 'Taquilla') return false;
  if (c.tipoPasajero !== undefined && c.tipoPasajero !== 'Adulto' && c.boletos !== undefined && c.boletos !== 1) return false;
  return true;
}

const RIESGO = {
  tipoPasajero: { Adulto: [1, 3], Estudiante: [3, 3], TerceraEdad: [3, 4], Discapacidad: [3, 4], Menor: [2, 3] },
  destino: { Quito: [1, 3], Guayaquil: [1, 3], Cuenca: [2, 3], Loja: [2, 3], Manta: [2, 3] },
  metodoPago: { TarjetaCredito: [4, 5], TarjetaDebito: [2, 4], Transferencia: [3, 4], BilleteraMovil: [4, 4], Efectivo: [1, 3] },
  canal: { AppAndroid: [2, 4], AppIOS: [4, 4], WebChrome: [1, 3], WebFirefox: [2, 2], Taquilla: [1, 2] },
  clase: { Normal: [1, 2], SemiCama: [2, 3], Ejecutivo: [3, 4] },
  boletos: { 1: [1, 2], 3: [2, 3], 5: [3, 4] },
};

/** Riesgo de un caso = probabilidad combinada de falla × impacto máximo, normalizado a [0, 1]. */
function riesgo(caso) {
  let noFalla = 1, impacto = 0;
  for (const [p, v] of Object.entries(caso)) {
    const [prob, imp] = RIESGO[p][v];
    noFalla *= 1 - prob / 25; // probabilidad 5 → 20 % de propensión por valor
    impacto = Math.max(impacto, imp);
  }
  return ((1 - noFalla) * impacto) / ((1 - (1 - 5 / 25) ** 6) * 5);
}

module.exports = { PARAMETROS, valido, RIESGO, riesgo };
