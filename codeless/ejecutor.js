#!/usr/bin/env node
'use strict';
/**
 * Enfoque 2 (sin código): ejecutor de escenarios definidos como pasos en lenguaje de negocio (JSON),
 * con un repositorio de objetos y auto-reparación de localizadores, al estilo de TestCraft / Perfecto Scriptless.
 * El tester no escribe código: arma los pasos (abrir, seleccionar, pulsar, verificar...) y nombra los objetos.
 * Uso: node codeless/ejecutor.js [S01 S02 ...] [--json resultados/codeless.json]
 */
const fs = require('fs');
const path = require('path');
const { By } = require('selenium-webdriver');
const { crearNavegador, urlApp } = require('../selenium/navegador');

const OBJETOS = JSON.parse(fs.readFileSync(path.join(__dirname, 'objetos.json'), 'utf8'));
const xpTexto = (t) => `"${t}"`;

/** Ubica un objeto probando localizadores alternativos; informa si tuvo que "repararse". */
async function ubicar(driver, nombre) {
  const o = OBJETOS[nombre];
  if (!o) throw new Error(`El objeto "${nombre}" no está en el repositorio`);
  const estrategias = [
    ['id', o.id && By.id(o.id)],
    ['etiqueta', o.etiqueta && By.xpath(`//label[normalize-space()=${xpTexto(o.etiqueta)}]/following-sibling::*[1]`)],
    ['etiqueta parcial', o.etiqueta && By.xpath(`//label[contains(translate(.,'ABCDEFGHIJKLMNOPQRSTUVWXYZÁÉÍÓÚ','abcdefghijklmnopqrstuvwxyzáéíóú'),${xpTexto(o.etiqueta.split(' ').pop().toLowerCase())})]/following-sibling::*[1]`)],
    ['texto', o.texto && By.xpath(`//button[normalize-space()=${xpTexto(o.texto)}]`)],
    ['clase', o.clase && By.css(`.${o.clase}`)],
  ].filter(([, loc]) => loc);
  for (const [estrategia, loc] of estrategias) {
    const encontrados = await driver.findElements(loc);
    if (encontrados.length === 1) return { elemento: encontrados[0], estrategia, reparado: estrategia !== 'id' };
  }
  throw new Error(`No se encontró "${nombre}" con ninguno de sus localizadores`);
}

async function ejecutarEscenario(driver, escenario) {
  const reparaciones = [];
  const inicio = Date.now();
  for (const [i, paso] of escenario.pasos.entries()) {
    try {
      if (paso.accion === 'abrir') { await driver.get(urlApp()); continue; }
      const { elemento, estrategia, reparado } = await ubicar(driver, paso.objeto);
      if (reparado) reparaciones.push(`${paso.objeto} (por ${estrategia})`);
      switch (paso.accion) {
        case 'seleccionar': await elemento.findElement(By.css(`option[value="${paso.valor}"]`)).click(); break;
        case 'pulsar': await elemento.click(); break;
        case 'verificar_texto': {
          const t = await elemento.getText();
          if (t !== paso.valor) throw new Error(`se esperaba "${paso.valor}" y se obtuvo "${t}"`);
          break;
        }
        case 'verificar_contiene': {
          const t = await elemento.getText();
          if (!t.includes(paso.valor)) throw new Error(`"${t}" no contiene "${paso.valor}"`);
          break;
        }
        case 'verificar_visible':
          if (!(await elemento.isDisplayed())) throw new Error('no está visible');
          break;
        case 'verificar_habilitado':
          if (!(await elemento.isEnabled())) throw new Error('no está habilitado');
          break;
        default: throw new Error(`Acción desconocida: ${paso.accion}`);
      }
    } catch (e) {
      return { id: escenario.id, estado: 'fallido', paso: i + 1, error: `Paso ${i + 1} (${paso.accion} ${paso.objeto || ''}): ${e.message.split('\n')[0]}`, duracionMs: Date.now() - inicio, reparaciones };
    }
  }
  return { id: escenario.id, estado: 'aprobado', duracionMs: Date.now() - inicio, reparaciones };
}

async function ejecutar(ids = []) {
  const dir = path.join(__dirname, 'escenarios');
  const escenarios = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter((e) => !ids.length || ids.includes(e.id));
  const driver = await crearNavegador();
  try {
    const resultados = [];
    for (const e of escenarios) resultados.push(await ejecutarEscenario(driver, e));
    return resultados;
  } finally { await driver.quit(); }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const json = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
  ejecutar(args.filter((a) => /^S\d+$/.test(a))).then((r) => {
    for (const x of r) console.log(`${x.estado === 'aprobado' ? '\x1b[32m✓' : '\x1b[31m✗'} ${x.id}\x1b[0m ${x.duracionMs} ms${x.reparaciones.length ? `  (auto-reparado: ${[...new Set(x.reparaciones)].join(', ')})` : ''}${x.error ? `\n    ${x.error}` : ''}`);
    console.log(`\n${r.filter((x) => x.estado === 'aprobado').length}/${r.length} escenarios aprobados`);
    if (json) fs.writeFileSync(json, JSON.stringify(r, null, 2));
    process.exitCode = r.every((x) => x.estado === 'aprobado') ? 0 : 1;
  });
}
module.exports = { ejecutar };
