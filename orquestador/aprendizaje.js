'use strict';
/**
 * Modelo de predicción de fallas por caso: regresión logística con regularización L2,
 * entrenada con el historial de ejecuciones anteriores (resultado aprobado/fallido de cada caso).
 * Variables: un indicador por valor de parámetro y uno por cada par de valores (interacciones de 2 factores).
 */
function caracteristicas(caso) {
  const v = Object.entries(caso).map(([p, x]) => `${p}=${x}`);
  const pares = [];
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) pares.push(`${v[i]}&${v[j]}`);
  return [...v, ...pares];
}
const sigmoide = (z) => 1 / (1 + Math.exp(-z));

class ModeloFallas {
  constructor({ lambda = 0.05, tasa = 0.3, epocas = 400 } = {}) {
    Object.assign(this, { lambda, tasa, epocas, pesos: {}, sesgo: 0, muestras: 0 });
  }
  puntaje(caso) {
    return sigmoide(this.sesgo + caracteristicas(caso).reduce((s, f) => s + (this.pesos[f] || 0), 0));
  }
  /** Entrena con descenso de gradiente sobre todo el historial (historial: [{ caso, fallo }]). */
  entrenar(historial) {
    if (!historial.length) return this;
    const datos = historial.map((h) => ({ f: caracteristicas(h.caso), y: h.fallo ? 1 : 0 }));
    const positivos = datos.filter((d) => d.y).length;
    const pesoPos = positivos ? (datos.length - positivos) / positivos : 1; // compensa el desbalance de clases
    for (let e = 0; e < this.epocas; e++) {
      const grad = {};
      let gradSesgo = 0;
      for (const d of datos) {
        const error = (sigmoide(this.sesgo + d.f.reduce((s, f) => s + (this.pesos[f] || 0), 0)) - d.y) * (d.y ? pesoPos : 1);
        gradSesgo += error;
        for (const f of d.f) grad[f] = (grad[f] || 0) + error;
      }
      this.sesgo -= (this.tasa * gradSesgo) / datos.length;
      for (const [f, g] of Object.entries(grad)) this.pesos[f] = (this.pesos[f] || 0) - this.tasa * (g / datos.length + this.lambda * (this.pesos[f] || 0));
    }
    this.muestras = datos.length;
    return this;
  }
  /** Factores con más peso (lo que el modelo "aprendió"). */
  principales(n = 8) {
    return Object.entries(this.pesos).sort((a, b) => b[1] - a[1]).slice(0, n).map(([factor, peso]) => ({ factor, peso }));
  }
  toJSON() { return { sesgo: this.sesgo, pesos: this.pesos, muestras: this.muestras, lambda: this.lambda }; }
  static desde(json) { return Object.assign(new ModeloFallas(), json); }
}

module.exports = { ModeloFallas, caracteristicas };
