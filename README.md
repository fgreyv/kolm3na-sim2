# kolm3na-sim2

**Laboratorio de decisiones de ciberseguridad para CISO** — modelos interactivos de gestión derivados del **Modelo Kolm3na**: cartera de controles, tiempo de recuperación, cascadas de proveedores, capacidad del SOC y resumen para el comité.

Sitio publicado: <https://fgreyv.github.io/kolm3na-sim2/>

Del mismo cuerpo de trabajo: [Más Carbono, Menos Silicio](https://fgreyv.github.io/mas-carbono-menos-silicio/) (libro) · [Kolm3na Sim](https://fgreyv.github.io/kolm3na-sim/) (simulaciones del capítulo 3) · [Atlas K](https://fgreyv.github.io/kolm3na-atlas/) (indicadores país).

## Para quién es

Para **CISOs, gerentes de seguridad y consultores** que tienen que llevar decisiones de ciberseguridad al comité de dirección: cada módulo responde una pregunta de gestión con números que el directorio entiende (pérdida esperada, riesgo residual, retorno por dólar, costo por hora de paro, probabilidad de paro, tiempo de espera) y explica **qué gana el CISO** con la decisión.

## Módulos

- **Cartera de controles** (`inversion.html`) — Proceso: riesgo e inversión. Exposición anual `ALE = λ·L`, catálogo de 14 controles con costo y reducción multiplicativa, cartera óptima bajo presupuesto (enumeración exacta), curva de riesgo residual, Monte Carlo de pérdida anual (VaR 95%) y curva de excedencia. **Pregunta:** ¿dónde reduce más riesgo cada dólar?
- **Tiempo de recuperación** (`recuperacion.html`) — Proceso: continuidad y recuperación. Detección, contención, restauración, frecuencia de respaldo, inmutabilidad y ensayos; 3.000 incidentes simulados; histograma de pérdida y tabla antes/después (p95, paro p90, respaldo que sirve, rescate pagado). **Pregunta:** ¿cuánto cuesta cada hora de paro y cuánto ahorra mejorar RTO/RPO?
- **Cascadas de proveedores** (`proveedores.html`) — Proceso: riesgo de terceros. Red Barabási–Albert de proveedores, niveles crítico/alto/medio, propagación en cascada, procesos críticos detenidos; auditorías (reducen la falla) y redundancia (reducen el impacto, cobertura × 0,85); barrido de redundancia 0–100 %. **Pregunta:** ¿qué proveedor puede detener el negocio y cuánto compra la redundancia?
- **Capacidad del SOC** (`soc.html`) — Proceso: detección y respuesta. Cola M/M/c (Erlang C): alertas/día, minutos por alerta, analistas por turno, turnos, automatización (SOAR/triaje) y costo por analista; utilización, espera, MTTR, cola y punto de saturación; comparativa hoy vs 60 % de automatización. **Pregunta:** ¿cuántos analistas, cuánta automatización y qué pasa con uno menos?
- **Resumen para el comité** (`comite.html`) — Entregable: con tres números de la empresa (exposición anual, presupuesto, costo por hora de paro) arma el resumen ejecutivo, la tabla de los cuatro procesos, el **guion de cinco minutos**, el mapeo pregunta→módulo→entregable y la sección **«Del modelo al servicio»** (taller de datos de 90 min, calibración, cartera y escenarios, caso de negocio, seguimiento trimestral). Exporta JSON e imprime.

Cada módulo: controles con *presets*, métricas KPI, gráficos en canvas, exportación **CSV** y **PNG**, semilla reproducible, selector **EN | ES** y prueba de navegador.

## Estructura

```
index.html             portada: propósito, beneficios para el CISO y tarjetas de módulos
inversion.html         modelo 1: cartera de controles
recuperacion.html      modelo 2: tiempo de recuperación
proveedores.html       modelo 3: cadena de suministro
soc.html               modelo 4: capacidad del SOC
comite.html            entregable 5: resumen para el comité + uso en un servicio
metodologia.html       fórmulas, supuestos, límites y conexión con libro/Atlas
404.html               página de error de Pages
assets/css/style.css   estilos (tema claro/oscuro automático)
assets/js/core.js      modelos sin DOM: PRNG, distribuciones, cartera, Monte Carlo, recuperación, proveedores, Erlang C
assets/js/charts.js    gráficos canvas (línea, barras, histograma) y exportación CSV/PNG
assets/js/i18n.js      textos EN/ES (EN por defecto, ?lang=es, localStorage k3-lang)
assets/js/*.js         lógica de cada página
tests/                 pruebas unitarias (Node) y de navegador (Playwright)
.github/               plantillas de issue y de PR
```

Sin dependencias externas, sin llamadas de red y sin datos que salgan del navegador. Scripts solo `'self'`.

## Ejecutar en local

```
python3 -m http.server 8000
# http://localhost:8000/index.html
```

## Pruebas

```
# unitarias del núcleo (7 pruebas)
node --test tests/test_models.mjs

# navegador (Chromium headless, Playwright; 88 comprobaciones)
PLAYWRIGHT_BROWSERS_PATH=/home/hermes/.cache/ms-playwright \
  /home/hermes/pipelines/shared/venv/bin/python tests/test_site.py
```

Las pruebas de navegador verifican: carga de las 7 páginas en EN y ES, 0 errores de consola, todas las claves i18n resueltas, 0 desborde horizontal en móvil (375 px), presets, gráficos dibujados, métricas, descargas CSV/PNG/JSON, la saturación de la cola del SOC, la caída de probabilidad en proveedores y que el JSON del comité lleve la cartera dentro del presupuesto.

## Metodología, límites y licencia

Fórmulas y supuestos en [`metodologia.html`](https://fgreyv.github.io/kolm3na-sim2/metodologia.html). Son **modelos de gestión, no predicciones**: los costos y reducciones son ilustrativos y deben calibrarse con datos del cliente; cada resultado es reproducible con la semilla mostrada.

© 2025–2026 Freddy V. Grey · Texto y código: **CC BY-NC-SA 4.0** · Ver [`LICENSE`](LICENSE) y [`SECURITY.md`](SECURITY.md).
