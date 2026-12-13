'use strict';
/**
 * Defectos sembrados para el estudio comparativo (Parte 3). Se activan con ?defecto=N en la página
 * o con aplicarDefecto(N, Tarifas) en Node. 1-6: lógica de negocio; 7-12: interfaz (los aplica app.js).
 */
(function (raiz) {
  const DEFECTOS = {
    1: { tipo: 'lógica', descripcion: 'Descuento de estudiante de 10 % en lugar de 20 %' },
    2: { tipo: 'lógica', descripcion: 'Recargo de crédito de 0,05 en lugar de 0,50' },
    3: { tipo: 'lógica', descripcion: 'Permite que un menor compre fuera de taquilla' },
    4: { tipo: 'lógica', descripcion: 'Factor de clase Ejecutivo de 1,4 en lugar de 1,5' },
    5: { tipo: 'lógica', descripcion: 'Con 5 boletos solo cobra 4' },
    6: { tipo: 'lógica', descripcion: 'Trunca en lugar de redondear los centavos' },
    7: { tipo: 'interfaz', descripcion: 'El total se muestra sin dos decimales' },
    8: { tipo: 'interfaz', descripcion: 'El botón Comprar queda deshabilitado' },
    9: { tipo: 'interfaz', descripcion: 'Falta el destino Manta en la lista' },
    10: { tipo: 'interfaz', descripcion: 'El mensaje de error no se muestra' },
    11: { tipo: 'interfaz', descripcion: 'Al cambiar un dato se mantiene el total anterior' },
    12: { tipo: 'interfaz', descripcion: 'La confirmación indica un boleto de más' },
  };

  function aplicarDefecto(n, T) {
    const orig = { calcularTotal: T.calcularTotal, validar: T.validar };
    const sinErrores = (c) => orig.validar(c).length === 0;
    if (n === 1) T.calcularTotal = (c) => (c.tipoPasajero === 'Estudiante' && sinErrores(c) ? T.redondear(orig.calcularTotal(c) / 0.8 * 0.9) : orig.calcularTotal(c));
    if (n === 2) T.calcularTotal = (c) => (c.metodoPago === 'TarjetaCredito' && sinErrores(c) ? T.redondear(orig.calcularTotal(c) - 0.45) : orig.calcularTotal(c));
    if (n === 3) T.validar = (c) => orig.validar(c).filter((e) => !/menores/.test(e));
    if (n === 3) T.calcularTotal = (c) => orig.calcularTotal({ ...c, canal: c.tipoPasajero === 'Menor' ? 'Taquilla' : c.canal });
    if (n === 4) {
      T.calcularTotal = (c) => {
        if (c.clase !== 'Ejecutivo' || !sinErrores(c)) return orig.calcularTotal(c);
        const recargo = c.metodoPago === 'TarjetaCredito' ? 0.5 : 0;
        return T.redondear(((orig.calcularTotal(c) - recargo) / 1.5) * 1.4 + recargo);
      };
    }
    if (n === 5) T.calcularTotal = (c) => (c.boletos === 5 && sinErrores(c) ? orig.calcularTotal({ ...c, boletos: 4 }) : orig.calcularTotal(c));
    if (n === 6) T.calcularTotal = (c) => (sinErrores(c) ? Math.floor(orig.calcularTotal(c) * 10) / 10 : orig.calcularTotal(c));
    return () => Object.assign(T, orig);
  }

  const api = { DEFECTOS, aplicarDefecto };
  // Stryker disable next-line all: envoltura de carga
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  const n = Number(new URLSearchParams(location.search).get('defecto') || 0);
  raiz.__defecto = n;
  if (n >= 1 && n <= 6) aplicarDefecto(n, raiz.Tarifas);
})(typeof window !== 'undefined' ? window : globalThis);
