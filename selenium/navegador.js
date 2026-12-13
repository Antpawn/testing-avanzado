'use strict';
/**
 * Crea el navegador para Selenium WebDriver. En un equipo con Chrome instalado no hace falta configurar nada:
 * Selenium Manager descarga el chromedriver adecuado. Variables opcionales: CHROME_BIN, CHROMEDRIVER, HEADLESS=0.
 */
const path = require('path');
const { pathToFileURL } = require('url');
const { Builder } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

async function crearNavegador() {
  const opciones = new chrome.Options();
  if (process.env.HEADLESS !== '0') opciones.addArguments('--headless=new');
  opciones.addArguments('--no-sandbox', '--disable-dev-shm-usage', '--window-size=900,800', '--allow-file-access-from-files');
  if (process.env.CHROME_BIN) opciones.setChromeBinaryPath(process.env.CHROME_BIN);
  const builder = new Builder().forBrowser('chrome').setChromeOptions(opciones);
  if (process.env.CHROMEDRIVER) builder.setChromeService(new chrome.ServiceBuilder(process.env.CHROMEDRIVER));
  return builder.build();
}

/** URL de la página a probar: versión (v1 o v2) y defecto sembrado (0 = sin defecto). */
function urlApp() {
  const archivo = process.env.VERSION_UI === 'v2' ? 'index_v2.html' : 'index.html';
  const url = pathToFileURL(path.resolve(__dirname, '..', 'web', archivo)).href; // admite rutas con espacios (Windows)
  return `${url}?defecto=${process.env.DEFECTO || 0}`;
}

module.exports = { crearNavegador, urlApp };
