#!/usr/bin/env node
'use strict';
// Exporta el modelo combinatorio a los formatos de entrada de ACTS (NIST) y PICT (Microsoft) para comparar herramientas.
const fs = require('fs');
const path = require('path');
const { PARAMETROS } = require('./modelo');

const acts = ['[System]', 'Name: VentaBoletos', '', '[Parameter]',
  ...Object.entries(PARAMETROS).map(([p, v]) => `${p} (${typeof v[0] === 'number' ? 'int' : 'enum'}) : ${v.join(',')}`), '', '[Constraint]',
  'metodoPago = "Efectivo" => canal = "Taquilla"', 'tipoPasajero = "Menor" => canal = "Taquilla"', 'tipoPasajero != "Adulto" => boletos = 1', ''];
const pict = [...Object.entries(PARAMETROS).map(([p, v]) => `${p}: ${v.join(', ')}`), '',
  'IF [metodoPago] = "Efectivo" THEN [canal] = "Taquilla";', 'IF [tipoPasajero] = "Menor" THEN [canal] = "Taquilla";', 'IF [tipoPasajero] <> "Adulto" THEN [boletos] = 1;', ''];
fs.writeFileSync(path.join(__dirname, 'modelo_acts.txt'), acts.join('\n'));
fs.writeFileSync(path.join(__dirname, 'modelo_pict.txt'), pict.join('\n'));
console.log('Generados orquestador/modelo_acts.txt y orquestador/modelo_pict.txt');
