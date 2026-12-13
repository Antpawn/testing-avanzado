'use strict';
/**
 * Pruebas de integración automática.
 * 1. Descubre el grafo de dependencias leyendo los require('./...') de cada módulo (análisis con acorn).
 * 2. Ordena los módulos (orden topológico) y, para cada consumidor, carga sus dependencias reales
 *    envueltas en "proxies de contrato" que validan cada llamada contra la firma del proveedor.
 * 3. Genera entradas válidas a partir de la firma del consumidor y verifica su postcondición.
 * 4. Comprueba que todas las interfaces declaradas en el código fueron ejercitadas.
 */
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const walk = require('acorn-walk');
const { describe, it, expect } = require('./hibrido');
const { generarCasos } = require('./generador');

function descubrirGrafo(dir) {
  const grafo = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const nombre = path.basename(f, '.js');
    const ast = acorn.parse(fs.readFileSync(path.join(dir, f), 'utf8'), { ecmaVersion: 'latest' });
    grafo[nombre] = [];
    walk.simple(ast, {
      CallExpression(n) {
        if (n.callee.name === 'require' && n.arguments[0] && /^\.\//.test(n.arguments[0].value)) {
          grafo[nombre].push(path.basename(n.arguments[0].value, '.js'));
        }
      },
    });
  }
  return grafo;
}

function ordenTopologico(grafo) {
  const orden = [], visitado = new Set(), enCurso = new Set();
  const visitar = (n) => {
    if (visitado.has(n)) return;
    if (enCurso.has(n)) throw new Error(`Dependencia circular en ${n}`);
    enCurso.add(n);
    (grafo[n] || []).forEach(visitar);
    enCurso.delete(n); visitado.add(n); orden.push(n);
  };
  Object.keys(grafo).forEach(visitar);
  return orden;
}

/** Comprueba si un valor cumple un tipo de la firma; devuelve la lista de violaciones. */
function cumpleTipo(v, t, ruta) {
  const mal = (m) => [`${ruta}: ${m}`];
  switch (t.tipo) {
    case 'numero':
      if (typeof v !== 'number' || Number.isNaN(v)) return mal('no es número');
      if (t.finito && !Number.isFinite(v)) return mal('no es finito');
      if ((t.min !== undefined && v < t.min) || (t.max !== undefined && v > t.max)) return mal(`fuera de rango (${v})`);
      return [];
    case 'entero':
      if (!Number.isInteger(v)) return mal('no es entero');
      if ((t.min !== undefined && v < t.min) || (t.max !== undefined && v > t.max)) return mal(`fuera de rango (${v})`);
      return [];
    case 'texto': return typeof v === 'string' && v.length >= (t.minLargo || 0) ? [] : mal('texto inválido');
    case 'booleano': return typeof v === 'boolean' ? [] : mal('no es booleano');
    case 'enum': return t.valores.includes(v) ? [] : mal(`valor no permitido (${v})`);
    case 'servicio': return v && t.metodos.every((m) => typeof v[m] === 'function') ? [] : mal('servicio incompleto');
    case 'arreglo': {
      if (!Array.isArray(v)) return mal('no es arreglo');
      const errores = v.flatMap((e, i) => cumpleTipo(e, t.elementos, `${ruta}[${i}]`));
      if (t.ordenado && v.some((e, i) => i > 0 && v[i - 1] > e)) errores.push(`${ruta}: no está ordenado`);
      if (t.unicos && new Set(v).size !== v.length) errores.push(`${ruta}: tiene repetidos`);
      return errores;
    }
    case 'objeto':
      if (!v || typeof v !== 'object') return mal('no es objeto');
      return Object.entries(t.campos).flatMap(([k, ct]) => cumpleTipo(v[k], ct, `${ruta}.${k}`));
    default: return [];
  }
}

/** Envuelve las funciones exportadas de un módulo para validar argumentos y registrar llamadas. */
function envolver(nombreModulo, exportaciones, firmas, registro) {
  const copia = { ...exportaciones };
  for (const [clave, valor] of Object.entries(exportaciones)) {
    const firma = firmas[`${nombreModulo}.${clave}`];
    if (typeof valor !== 'function' || !firma) continue;
    copia[clave] = function (...args) {
      const violaciones = firma.parametros.flatMap((p, i) => cumpleTipo(args[i], p, p.nombre));
      registro.push({ proveedor: `${nombreModulo}.${clave}`, violaciones });
      return valor.apply(this, args);
    };
  }
  return copia;
}

function cargarConContratos(dir, modulo, grafo, firmas, registro) {
  const rutaDe = (m) => require.resolve(path.join(dir, m));
  Object.keys(grafo).forEach((m) => { delete require.cache[rutaDe(m)]; });
  for (const dep of ordenTopologico(grafo)) {
    if (dep === modulo) break;
    const exp = require(rutaDe(dep));
    require.cache[rutaDe(dep)].exports = envolver(dep, exp, firmas, registro);
  }
  const consumidor = require(rutaDe(modulo));
  Object.keys(grafo).forEach((m) => { delete require.cache[rutaDe(m)]; });
  return consumidor;
}

/** Registra las pruebas de integración automática de todos los módulos con dependencias. */
function integracionAutomatica({ dir, firmas, casosPorFuncion = 25 }) {
  const grafo = descubrirGrafo(dir);
  const interfaces = Object.entries(grafo).flatMap(([m, deps]) => deps.map((d) => `${m}→${d}`));
  const ejercitadas = new Set();
  describe('Integración automática', () => {
    it(`descubre el grafo de dependencias (${interfaces.join(', ')})`, () => {
      expect(interfaces.length).toBeGreaterThan(0);
      expect(() => ordenTopologico(grafo)).not.toThrow();
    });
    for (const modulo of ordenTopologico(grafo).filter((m) => grafo[m].length)) {
      for (const [clave, firma] of Object.entries(firmas).filter(([k]) => k.startsWith(`${modulo}.`))) {
        const casos = generarCasos(firma, { semilla: 7 }).filter((c) => c.valido).slice(0, casosPorFuncion);
        it(`${clave} cumple los contratos de ${grafo[modulo].join(', ')} en ${casos.length} casos generados`, async () => {
          const registro = [];
          const mod = cargarConContratos(dir, modulo, grafo, firmas, registro);
          const fn = mod[clave.split('.')[1]];
          for (const c of casos) {
            let r, error = null;
            try { r = await fn(...c.args); } catch (e) { error = e; }
            const permitido = error && (firma.erroresPermitidos || []).some((p) => error instanceof p.tipo && p.mensaje.test(error.message));
            expect(error === null || permitido).toSatisfy((x) => x, `sin errores con entrada válida (${error && error.message})`);
            if (!error) expect(r).toSatisfy((x) => firma.post(x, c.args), 'la postcondición del consumidor');
          }
          const violaciones = registro.flatMap((r) => r.violaciones.map((v) => `${r.proveedor} ← ${v}`));
          expect(violaciones).toEqual([]);
          registro.forEach((r) => ejercitadas.add(`${modulo}→${r.proveedor.split('.')[0]}`));
        });
      }
    }
    it('ejercita todas las interfaces descubiertas', () => {
      const directas = interfaces.filter((i) => !ejercitadas.has(i));
      expect(directas).toEqual([]);
    });
  });
  return { grafo, interfaces };
}

module.exports = { integracionAutomatica, descubrirGrafo, ordenTopologico, cumpleTipo };
