'use strict';
// Integración automática: descubre dependencias y verifica los contratos en cada interfaz.
const path = require('path');
const { integracionAutomatica } = require('../../framework/integracion');
integracionAutomatica({ dir: path.join(__dirname, '../../src'), firmas: require('../../contratos/firmas') });
