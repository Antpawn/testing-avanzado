'use strict';
/**
 * Generación automática de pruebas basada en tipos.
 * A partir de la "firma" de una función (tipos, restricciones, errores y postcondición),
 * genera valores frontera válidos y valores inválidos, y registra una prueba por caso.
 *
 * Tipos soportados: numero, entero, texto, booleano, enum, arreglo, objeto, servicio.
 */
const { it, expect } = require('./hibrido');

function azarSemilla(semilla) {
  let s = semilla >>> 0 || 7;
  return () => { s = (s * 1103515245 + 12345) >>> 0; return s / 2 ** 32; };
}

/** Valores válidos representativos (fronteras y típicos) para un tipo. */
function validos(t, azar) {
  switch (t.tipo) {
    case 'numero': {
      const min = t.min ?? -1e6, max = t.max ?? 1e6;
      return [...new Set([min, max, 0, -1, 1, 0.5, -2.75, Math.round(azar() * (max - min) + min)])].filter((v) => v >= min && v <= max);
    }
    case 'entero': {
      const min = t.min ?? -1000, max = t.max ?? 1000;
      return [...new Set([min, min + 1, max - 1, max, Math.floor((min + max) / 2), 0, 1])].filter((v) => v >= min && v <= max);
    }
    case 'texto': return ['', 'a', 'ñandú áé', 'x'.repeat(t.maxLargo ?? 50)].filter((v) => v.length >= (t.minLargo ?? 0));
    case 'servicio': return [t.crearFalso()];
    case 'booleano': return [true, false];
    case 'enum': return [...t.valores];
    case 'arreglo': {
      const elem = validos(t.elementos, azar);
      const largos = [0, 1, 2, 7, t.maxLargo ?? 25];
      return largos.map((n) => {
        let a = Array.from({ length: n }, () => elem[Math.floor(azar() * elem.length)]);
        if (t.unicos) a = [...new Set(a)];
        if (t.ordenado) a.sort((x, y) => x - y);
        return a;
      });
    }
    case 'objeto': {
      // Un caso con el primer valor de cada campo y luego un caso por cada valor de cada campo (cobertura de valores)
      const campos = Object.entries(t.campos);
      const base = Object.fromEntries(campos.map(([k, ct]) => [k, validos(ct, azar)[0]]));
      const casos = [base];
      for (const [k, ct] of campos) for (const v of validos(ct, azar).slice(1)) casos.push({ ...base, [k]: v });
      return casos;
    }
    default: return [];
  }
}

/** Valores inválidos para un tipo (incluye tipos incorrectos y valores fuera de rango). */
function invalidos(t) {
  const comunes = [undefined, null];
  switch (t.tipo) {
    case 'numero': return [...comunes, '3', NaN, ...(t.finito ? [Infinity, -Infinity] : []), ...(t.min !== undefined ? [t.min - 1] : []), ...(t.max !== undefined ? [t.max + 1] : [])];
    case 'entero': return [...comunes, 2.5, '1', NaN, ...(t.min !== undefined ? [t.min - 1] : []), ...(t.max !== undefined ? [t.max + 1] : [])];
    case 'texto': return [...comunes, 42, {}, ...(t.minLargo ? [''] : [])];
    case 'servicio': return [];
    case 'booleano': return [...comunes, 'true', 1];
    case 'enum': return [...comunes, 'NoExiste', ''];
    case 'arreglo': return [...comunes, 'a,b', 42, {}];
    case 'objeto': {
      const base = validos(t, azarSemilla(1))[0];
      const casos = [...comunes, 'texto'];
      for (const [k, ct] of Object.entries(t.campos)) for (const v of invalidos(ct)) casos.push({ ...base, [k]: v });
      return casos;
    }
    default: return comunes;
  }
}

/**
 * Genera los casos de una firma: combina valores válidos de cada parámetro (sin explosión: cada valor aparece al menos una vez)
 * y agrega, para cada parámetro, sus valores inválidos con el resto válido.
 */
function generarCasos(firma, { semilla = 42, maximo = 200 } = {}) {
  const azar = azarSemilla(semilla);
  const params = firma.parametros;
  const vals = params.map((p) => validos(p, azar));
  const casos = [];
  const n = Math.max(...vals.map((v) => v.length), 1);
  for (let i = 0; i < n; i++) casos.push({ args: vals.map((v) => v[i % v.length]), valido: true });
  params.forEach((p, j) => {
    for (const inv of invalidos(p).filter((v) => !(p.opcional && v === undefined))) {
      const args = vals.map((v) => v[0]);
      args[j] = inv;
      casos.push({ args, valido: false, parametro: p.nombre });
    }
  });
  // Restricciones entre parámetros: si un caso "válido" las viola, se marca como inválido
  for (const c of casos) {
    if (c.valido && firma.restriccion && !firma.restriccion(...c.args)) c.valido = false;
  }
  return casos.slice(0, maximo);
}

const resumen = (args) => args.map((a) => {
  const s = JSON.stringify(a);
  return s === undefined ? String(a) : s.length > 40 ? s.slice(0, 37) + '...' : s;
}).join(', ');

/** Registra en el framework una prueba por cada caso generado. */
function generarPruebas(fn, firma, opciones = {}) {
  const casos = generarCasos(firma, opciones);
  for (const c of casos) {
    it(`${c.valido ? 'válido' : 'inválido'}: ${firma.nombre}(${resumen(c.args)})`, async () => {
      if (!c.valido) {
        let error = null;
        try { await fn(...c.args); } catch (e) { error = e; }
        expect(error).toSatisfy((e) => e && firma.errores.some((T) => e instanceof T), `lanzar ${firma.errores.map((T) => T.name).join('/')}`);
        return;
      }
      let resultado, error = null;
      try { resultado = await fn(...c.args); } catch (e) { error = e; }
      if (error) {
        const permitido = (firma.erroresPermitidos || []).some((p) => error instanceof p.tipo && p.mensaje.test(error.message));
        expect(permitido).toSatisfy((x) => x, `no lanzar con entrada válida (lanzó ${error.message})`);
        return;
      }
      expect(resultado).toSatisfy((r) => firma.post(r, c.args), 'la postcondición');
    }, { meta: { generada: true } });
  }
  return casos;
}

module.exports = { generarCasos, generarPruebas, validos, invalidos };
