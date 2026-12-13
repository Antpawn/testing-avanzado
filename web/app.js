'use strict';
/**
 * Interfaz de compra de boletos. Lógica de presentación separada en funciones puras
 * (formatearTotal, mensajeConfirmacion) para poder probarlas también en Node con Jasmine.
 */
(function (raiz) {
  const defecto = () => (raiz.__defecto || 0);
  function formatearTotal(valor) {
    return defecto() === 7 ? `$${valor}` : `$${valor.toFixed(2)}`;
  }
  function mensajeConfirmacion(boletos) {
    const n = defecto() === 12 ? boletos + 1 : boletos;
    return `Compra confirmada: ${n} ${n === 1 ? 'boleto' : 'boletos'}`;
  }
  const api = { formatearTotal, mensajeConfirmacion };
  // Stryker disable next-line all: envoltura de carga
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  raiz.App = api;

  const campo = (n) => document.querySelector(`[data-campo="${n}"]`);
  const leer = () => ({
    tipoPasajero: campo('tipoPasajero').value, destino: campo('destino').value, metodoPago: campo('metodoPago').value,
    canal: campo('canal').value, clase: campo('clase').value, boletos: Number(campo('boletos').value),
  });
  function calcular() {
    const compra = leer();
    const errores = raiz.Tarifas.validar(compra);
    const caja = campo('errores');
    if (errores.length) {
      caja.textContent = errores.join('. ');
      caja.hidden = defecto() === 10;
      campo('total').textContent = '—';
      campo('comprar').disabled = true;
      return;
    }
    caja.textContent = ''; caja.hidden = true;
    campo('total').textContent = formatearTotal(raiz.Tarifas.calcularTotal(compra));
    campo('comprar').disabled = defecto() === 8;
  }
  function comprar() {
    campo('mensaje').textContent = mensajeConfirmacion(leer().boletos);
  }
  document.addEventListener('DOMContentLoaded', () => {
    if (defecto() === 9) campo('destino').querySelector('option[value="Manta"]').remove();
    campo('calcular').addEventListener('click', calcular);
    campo('comprar').addEventListener('click', comprar);
    document.querySelectorAll('select').forEach((s) => s.addEventListener('change', () => {
      if (defecto() === 11) return; // la interfaz no limpia el total anterior
      campo('total').textContent = '—'; campo('comprar').disabled = true; campo('mensaje').textContent = '';
    }));
  });
})(typeof window !== 'undefined' ? window : globalThis);
