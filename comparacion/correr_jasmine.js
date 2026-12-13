'use strict';
// Ejecuta un archivo de especificaciones con Jasmine y guarda estado y duración de cada prueba en JSON.
const fs = require('fs');
const path = require('path');
const Jasmine = require('jasmine');
const [spec, salida, helper] = process.argv.slice(2);
const j = new Jasmine({ projectBaseDir: process.cwd() });
j.loadConfig({ spec_dir: '.', spec_files: [spec], helpers: helper ? [helper] : [], env: { random: false } });
j.exitOnCompletion = false;
j.env.clearReporters();
const r = [];
let t0;
j.addReporter({ specStarted: () => { t0 = process.hrtime.bigint(); },
  specDone: (s) => r.push({ id: s.description.slice(0, 3), estado: s.status === 'passed' ? 'aprobado' : 'fallido', duracionMs: Number(process.hrtime.bigint() - t0) / 1e6,
    error: s.failedExpectations.map((f) => f.message).join(' | ') }) });
j.execute().then(() => fs.writeFileSync(path.resolve(salida), JSON.stringify(r)));
