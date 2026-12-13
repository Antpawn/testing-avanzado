'use strict';
// Ejecuta Jasmine una vez con una semilla y guarda el resultado de cada prueba (estado, tiempo, orden).
const Jasmine = require('jasmine');
const [semilla, salida, incluirDemo] = process.argv.slice(2);
const j = new Jasmine({ projectBaseDir: process.cwd() });
j.loadConfig({ spec_dir: '.', spec_files: ['spec/**/*.spec.js', ...(incluirDemo === 'si' ? ['spec_demo/**/*.spec.js'] : [])], env: { random: true } });
j.seed(semilla);
j.exitOnCompletion = false;
const pruebas = [];
let orden = 0, inicio;
j.env.clearReporters();
j.addReporter({
  specStarted: () => { inicio = process.hrtime.bigint(); },
  specDone: (r) => pruebas.push({ id: r.fullName, archivo: r.filename ? require('path').relative(process.cwd(), r.filename) : '', estado: r.status,
    duracionMs: Number(process.hrtime.bigint() - inicio) / 1e6, orden: orden++, error: r.failedExpectations.map((f) => f.message).join(' | ') }),
});
j.execute().then(() => require('fs').writeFileSync(salida, JSON.stringify({ semilla: Number(semilla), pruebas })));
