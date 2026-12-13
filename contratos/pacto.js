'use strict';
/**
 * Contract testing dirigido por el consumidor (estilo Pact), sin servidor:
 * el consumidor publica un "pacto" JSON con las interacciones que espera; a partir de él
 * se crea un doble de prueba para el consumidor y se verifica al proveedor real reproduciendo cada interacción.
 */
const fs = require('fs');
const path = require('path');

const cargarPacto = (nombre) => JSON.parse(fs.readFileSync(path.join(__dirname, nombre), 'utf8'));

/** Comparadores de respuesta: valor exacto o reglas {"tipo": "entero", "min": 0} / {"enum": [...]}. */
function cumpleRegla(valor, regla) {
  if (regla === null || typeof regla !== 'object' || Array.isArray(regla)) return JSON.stringify(valor) === JSON.stringify(regla);
  if (regla.tipo === 'entero') return Number.isInteger(valor) && (regla.min === undefined || valor >= regla.min);
  if (regla.tipo === 'texto') return typeof valor === 'string' && (!regla.patron || new RegExp(regla.patron).test(valor));
  if (regla.enum) return regla.enum.includes(valor);
  if (regla.campos) return valor && Object.entries(regla.campos).every(([k, r]) => cumpleRegla(valor[k], r));
  return false;
}
/** Ejemplo concreto que cumple una regla (lo que devuelve el doble de prueba). */
function ejemplo(regla) {
  if (regla === null || typeof regla !== 'object' || Array.isArray(regla)) return regla;
  if ('ejemplo' in regla) return regla.ejemplo;
  if (regla.campos) return Object.fromEntries(Object.entries(regla.campos).map(([k, r]) => [k, ejemplo(r)]));
  return regla.enum ? regla.enum[0] : regla.min ?? 0;
}

function dobleDesdePacto(pacto, asincrono = false) {
  return (...args) => {
    const inter = pacto.interacciones.find((i) => JSON.stringify(i.solicitud) === JSON.stringify(args));
    if (!inter) throw new Error(`Interacción no definida en el pacto ${pacto.proveedor}: ${JSON.stringify(args)}`);
    if (inter.respuesta.error) {
      const e = Object.assign(new Error(inter.respuesta.error.mensaje || 'error'), inter.respuesta.error);
      if (asincrono) return Promise.reject(e);
      throw e;
    }
    const v = ejemplo(inter.respuesta.cuerpo);
    return asincrono ? Promise.resolve(v) : v;
  };
}

async function verificarProveedor(pacto, implementacion) {
  const resultados = [];
  for (const inter of pacto.interacciones) {
    let valor, error = null;
    try { valor = await implementacion(...inter.solicitud); } catch (e) { error = e; }
    const ok = inter.respuesta.error ? !!error && (!inter.respuesta.error.nombre || error.name === inter.respuesta.error.nombre || error.codigo === inter.respuesta.error.codigo)
      : !error && cumpleRegla(valor, inter.respuesta.cuerpo);
    resultados.push({ descripcion: inter.descripcion, ok, obtenido: error ? `${error.name}: ${error.message}` : valor });
  }
  return resultados;
}

module.exports = { cargarPacto, dobleDesdePacto, verificarProveedor, cumpleRegla };
