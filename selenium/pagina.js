'use strict';
// Page Object de la página de venta: concentra los localizadores para facilitar el mantenimiento.
const { By, until } = require('selenium-webdriver');

const LOCALIZADORES = {
  tipoPasajero: By.id('tipoPasajero'), destino: By.id('destino'), metodoPago: By.id('metodoPago'), canal: By.id('canal'),
  clase: By.id('clase'), boletos: By.id('boletos'), calcular: By.id('calcular'), comprar: By.id('comprar'),
  total: By.id('total'), errores: By.id('errores'), mensaje: By.id('mensaje'),
};

class PaginaVenta {
  constructor(driver) { this.driver = driver; }
  async abrir(url) {
    await this.driver.get(url);
    await this.driver.wait(until.elementLocated(LOCALIZADORES.calcular), 3000);
  }
  async elemento(nombre) { return this.driver.findElement(LOCALIZADORES[nombre]); }
  async seleccionar(campo, valor) {
    const select = await this.elemento(campo);
    await select.findElement(By.css(`option[value="${valor}"]`)).click();
  }
  async llenar(compra) {
    for (const [campo, valor] of Object.entries(compra)) await this.seleccionar(campo, String(valor));
  }
  async calcular() { await (await this.elemento('calcular')).click(); }
  async comprar() { await (await this.elemento('comprar')).click(); }
  async texto(nombre) { return (await this.elemento(nombre)).getText(); }
  async visible(nombre) { return (await this.elemento(nombre)).isDisplayed(); }
  async habilitado(nombre) { return (await this.elemento(nombre)).isEnabled(); }
}

module.exports = { PaginaVenta, LOCALIZADORES };
