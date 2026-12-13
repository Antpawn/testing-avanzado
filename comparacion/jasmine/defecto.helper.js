'use strict';
// Aplica en Node el defecto indicado en la variable DEFECTO (solo para el experimento comparativo).
const n = Number(process.env.DEFECTO || 0);
globalThis.__defecto = n;
if (n >= 1 && n <= 6) require('../../web/defectos').aplicarDefecto(n, require('../../src/tarifas'));
