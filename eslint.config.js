'use strict';
// Análisis estático: reglas recomendadas de ESLint + reglas de SonarJS (las mismas de SonarQube para JavaScript).
const js = require('@eslint/js');
const sonarjs = require('eslint-plugin-sonarjs');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'resultados/**', '.stryker-tmp/**', 'dashboard/vendor/**', 'spec_demo/**', 'reporte*/**', 'coverage/**', '.nyc_output/**'] },
  js.configs.recommended,
  sonarjs.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser, ...globals.jasmine } },
    rules: {
      complexity: ['warn', 10],
      'max-depth': ['warn', 4],
      'sonarjs/cognitive-complexity': ['warn', 15],
    },
  },
  {
    // En pruebas y herramientas se aceptan patrones propios de los generadores (números mágicos, funciones anidadas, azar con semilla).
    files: ['spec/**', 'pruebas/**', 'comparacion/**', 'metricas/**', 'orquestador/**', 'confiabilidad/**', 'framework/**', 'codeless/**', 'selenium/**', 'contratos/**', 'pipeline/**', 'dashboard/**'],
    rules: { 'sonarjs/no-nested-template-literals': 'off', 'sonarjs/no-nested-functions': 'off', 'sonarjs/pseudo-random': 'off', 'sonarjs/no-nested-conditional': 'off', 'sonarjs/cognitive-complexity': ['warn', 25] },
  },
];
