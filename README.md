# Testing avanzado: expansión y síntesis

Continuación del proyecto de búsqueda binaria (Jasmine, nyc, ESLint, PICT). Este repositorio integra:

| Parte | Requisito | Dónde está |
|---|---|---|
| 1.1 | Mini-framework híbrido (Jasmine + integración automática + espías + generación por tipos) | `framework/`, `pruebas/hibrido/` |
| 1.2 | Búsqueda binaria: property-based, mutation y contract testing | `spec/propiedades.spec.js`, `stryker.conf.json`, `spec/mutantes.spec.js`, `spec/contratos.spec.js`, `contratos/` |
| 1.3 | Métricas: complejidad por prueba, pruebas inestables, tiempos, cobertura vs. defectos | `metricas/`, `spec_demo/` |
| 2.1 | Orquestación combinatoria con riesgo y aprendizaje | `orquestador/` |
| 2.2 | Pipeline integral | `pipeline/pipeline.js`, `.github/workflows/pipeline.yml` |
| 3.1 | Comparación sin código vs. Jasmine vs. Selenium, con estadística y ROI | `codeless/`, `selenium/`, `comparacion/`, `web/` |
| 3.2 | Modelo predictivo de confiabilidad por módulo | `confiabilidad/` |
| Entregable | Dashboard interactivo | `dashboard/index.html` |

## Requisitos

- Node.js 20 o superior.
- Google Chrome (solo para las etapas sin código y Selenium; Selenium Manager descarga el driver automáticamente).

## Uso rápido

```bash
npm install
npm run pipeline          # las 9 etapas con sus puertas de calidad (≈ 1 minuto)
```

Luego abra `dashboard/index.html` en el navegador (doble clic; no necesita servidor).

Comandos individuales:

| Comando | Qué hace |
|---|---|
| `npm test` | Todas las pruebas Jasmine (unitarias, propiedades, contratos, mutantes) |
| `npm run test:hibrido` | Pruebas del framework propio (espías, generadas por tipos, integración automática) |
| `npm run cobertura` | Cobertura con Istanbul (nyc) |
| `npm run mutacion` | Stryker; informe en `resultados/mutacion/index.html` |
| `npm run estatico` | ESLint con reglas de SonarJS |
| `npm run metricas` | 30 ejecuciones aleatorias: complejidad, inestabilidad, tiempos, cobertura vs. defectos |
| `npm run combinatorias` | IPOG + priorización por riesgo + aprendizaje con 6 versiones |
| `npm run sincodigo` | Escenarios sin código (`codeless/escenarios/*.json`) en Chrome |
| `npm run selenium` | Los mismos escenarios con Selenium WebDriver |
| `npm run comparacion` | Experimento comparativo completo (≈ 3 minutos) |
| `npm run confiabilidad` | Modelo predictivo de confiabilidad |
| `npm run dashboard` | Regenera los datos del tablero |

Variables útiles: `HEADLESS=0` muestra el navegador; `VERSION_UI=v2` usa la interfaz rediseñada; `DEFECTO=1..12` activa un defecto sembrado.

## Estructura

```
src/            código bajo prueba (busqueda, tarifas, reservas, pagos, venta)
framework/      framework híbrido: núcleo, espías, generador por tipos, integración automática, CLI
pruebas/        pruebas escritas con el framework híbrido
spec/           pruebas Jasmine (unitarias, propiedades, contratos, mutantes)
spec_demo/      pruebas inestables de demostración para validar el detector
contratos/      firmas de tipos, pactos consumidor-proveedor y pasarela de pruebas
metricas/       sistema de métricas y funciones estadísticas
orquestador/    modelo combinatorio, IPOG, versiones simuladas, aprendizaje, exportación a ACTS/PICT
web/            página de venta (v1 y v2) y defectos sembrados
codeless/       ejecutor sin código, repositorio de objetos y escenarios
selenium/       pruebas Selenium WebDriver con Page Object
comparacion/    escenarios, implementación Jasmine, experimento y supuestos de ROI
confiabilidad/  campaña de inyección de fallas, modelos SRGM y predicción integrada
pipeline/       orquestador del pipeline
dashboard/      tablero interactivo (Chart.js)
resultados/     salidas de cada etapa (JSON)
```

## Decisiones y limitaciones declaradas

- **SonarQube**: el pipeline aplica las reglas de SonarJS con ESLint; el servidor SonarQube es opcional (`docs/SonarQube.md`).
- **ACTS**: se implementó IPOG, el algoritmo de ACTS; el modelo se exporta a `orquestador/modelo_acts.txt` para usarlo en ACTS (no probado en la herramienta).
- **TestCraft**: fue adquirido por Perforce en 2020 e integrado en Perfecto Scriptless (comercial). Se construyó un ejecutor sin código con el mismo enfoque (pasos de negocio, repositorio de objetos y auto-reparación de localizadores).
- **SMERFS / Frestimate**: herramientas heredadas o comerciales. Se implementaron sus familias de modelos: Goel-Okumoto y Musa-Okumoto (SMERFS) y predicción por complejidad (Frestimate).
- **Datos simulados**: el historial de versiones del orquestador y los defectos de la comparación son fallas sembradas a propósito; la campaña de confiabilidad usa los mutantes de Stryker como fallas latentes. Los costos del ROI son supuestos editables en `comparacion/supuestos.json`.
