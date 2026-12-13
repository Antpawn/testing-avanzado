'use strict';
// Property-based testing con fast-check: se verifican propiedades sobre cientos de entradas aleatorias.
// La regla de Sonar "assertions-in-tests" no reconoce fc.assert como afirmación (falso positivo).
/* eslint-disable sonarjs/assertions-in-tests */
const fc = require('fast-check');
const { busquedaBinaria } = require('../src/busqueda');
const tarifas = require('../src/tarifas');
const { asignarAsientos, CAPACIDAD } = require('../src/reservas');

const PARAMS = { numRuns: 300, seed: 2026 };
const numero = fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true });
const listaOrdenada = fc.array(numero, { maxLength: 200 }).map((a) => a.sort((x, y) => x - y));
const listaUnica = fc.uniqueArray(fc.integer({ min: -1000, max: 1000 }), { maxLength: 200 }).map((a) => a.sort((x, y) => x - y));

describe('Propiedades de la búsqueda binaria', () => {
  it('P1: si devuelve un índice, en esa posición está el valor buscado', () => {
    fc.assert(fc.property(listaOrdenada, numero, (lista, v) => {
      const i = busquedaBinaria(lista, v);
      return i === -1 || lista[i] === v;
    }), PARAMS);
  });

  it('P2: devuelve -1 si y solo si el valor no está en la lista (oráculo: búsqueda lineal)', () => {
    fc.assert(fc.property(listaOrdenada, numero, (lista, v) => (busquedaBinaria(lista, v) === -1) === !lista.includes(v)), PARAMS);
  });

  it('P3: encuentra cualquier elemento elegido de la lista, incluso con duplicados', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: -50, max: 50 }), { minLength: 1, maxLength: 100 }), fc.nat(), (a, k) => {
      const lista = a.sort((x, y) => x - y);
      const v = lista[k % lista.length];
      return lista[busquedaBinaria(lista, v)] === v;
    }), PARAMS);
  });

  it('P4: con elementos únicos devuelve exactamente indexOf', () => {
    fc.assert(fc.property(listaUnica, fc.integer({ min: -1000, max: 1000 }), (lista, v) => busquedaBinaria(lista, v) === lista.indexOf(v)), PARAMS);
  });

  it('P5 (metamórfica): desplazar lista y valor por una constante no cambia el resultado', () => {
    fc.assert(fc.property(listaUnica, fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: -500, max: 500 }), (lista, v, c) =>
      busquedaBinaria(lista, v) === busquedaBinaria(lista.map((x) => x + c), v + c)), PARAMS);
  });

  it('P6 (complejidad): lee como máximo ⌊log2 n⌋ + 1 posiciones', () => {
    fc.assert(fc.property(listaOrdenada, numero, (lista, v) => {
      let lecturas = 0;
      const espiada = new Proxy(lista, { get: (o, k) => {
        if (/^\d+$/.test(String(k))) lecturas++;
        return o[k];
      } });
      busquedaBinaria(espiada, v);
      // cada iteración lee la posición media una o dos veces (comparaciones === y <)
      return lecturas <= 2 * (Math.floor(Math.log2(Math.max(lista.length, 1))) + 1);
    }), PARAMS);
  });

  it('P7: no modifica la lista de entrada', () => {
    fc.assert(fc.property(listaOrdenada, numero, (lista, v) => {
      const copia = [...lista];
      busquedaBinaria(lista, v);
      return lista.length === copia.length && lista.every((x, i) => Object.is(x, copia[i]));
    }), PARAMS);
  });

  it('P8: cualquier valor no numérico o no finito como objetivo lanza TypeError', () => {
    const invalido = fc.oneof(fc.string(), fc.boolean(), fc.constant(null), fc.constant(undefined), fc.constant(NaN),
      fc.constant(Infinity), fc.constant(-Infinity), fc.object());
    fc.assert(fc.property(listaOrdenada, invalido, (lista, v) => {
      try { busquedaBinaria(lista, v); return false; } catch (e) { return e instanceof TypeError; }
    }), PARAMS);
  });
});

describe('Propiedades de tarifas y reservas', () => {
  const compraValida = fc.record({
    tipoPasajero: fc.constantFrom(...Object.keys(tarifas.DESCUENTO)), destino: fc.constantFrom(...Object.keys(tarifas.TARIFA)),
    metodoPago: fc.constantFrom(...tarifas.METODOS), canal: fc.constantFrom(...tarifas.CANALES),
    clase: fc.constantFrom(...Object.keys(tarifas.CLASE)), boletos: fc.integer({ min: 1, max: 5 }),
  }).filter((c) => tarifas.validar(c).length === 0);

  it('P9: un pasajero con descuento nunca paga más que un adulto en las mismas condiciones', () => {
    fc.assert(fc.property(compraValida, (c) => tarifas.calcularTotal(c) <= tarifas.calcularTotal({ ...c, tipoPasajero: 'Adulto', canal: c.canal })), PARAMS);
  });

  it('P10: el recargo por crédito es exactamente 0,50 frente a débito', () => {
    fc.assert(fc.property(compraValida.filter((c) => c.metodoPago === 'TarjetaCredito'), (c) =>
      Math.abs(tarifas.calcularTotal(c) - tarifas.calcularTotal({ ...c, metodoPago: 'TarjetaDebito' }) - 0.5) < 0.011), PARAMS);
  });

  it('P11: los asientos asignados son libres, distintos y caben en el bus', () => {
    const clase = fc.constantFrom(...Object.keys(CAPACIDAD));
    fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: 1, max: 40 }), { maxLength: 40 }), fc.integer({ min: 1, max: 6 }), clase, (ocupados, n, cl) => {
      let r;
      try { r = asignarAsientos(ocupados, n, cl); } catch (e) { return /suficientes/.test(e.message); }
      return r.length === n && new Set(r).size === n && r.every((x) => x >= 1 && x <= CAPACIDAD[cl] && !ocupados.includes(x));
    }), PARAMS);
  });
});
