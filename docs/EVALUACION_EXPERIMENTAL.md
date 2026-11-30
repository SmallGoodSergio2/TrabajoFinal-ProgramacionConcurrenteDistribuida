# Evaluación experimental — SOP-RF (CC65)

La evidencia del **capítulo 6 del informe** son capturas del frontend en Vercel
(`https://sop-rf-frontend.vercel.app/`) conectado al coordinador SOP-RF: predicción,
entrenamiento distribuido y métricas en vivo del clúster. No se documentan rutas HTTP
como figuras de evaluación.

## Evidencias de interfaz (informe)

| Figura | Evidencia |
|--------|-----------|
| Panel con predicción | Pestaña Predicción · distrito/año/mes · top clase + probs |
| Resultado de entrenamiento | Pestaña Entrenar · 120 árboles · 5 nodos · tiempo Fan-Out |
| Métricas del clúster | Pestaña Cluster · nodos / salud en vivo |
| Historial operativo | Pestaña Auditoría · bitácora de accesos y acciones |
| Recursos en tiempo real | Monitor tipo Conky durante el entrenamiento |

## Lectura operativa

- Predicción en panel con latencia sub-milisegundo en demo (MIRAFLORES · dic/2026).
- Entrenamiento distribuido visible en UI: `OK · 1.76 s · 120 árboles · 5 nodos`.
- El monitor muestra carga por nodo durante el Fan-Out; en reposo vuelve a 0 %.

## Bench local (complementario, no figura del cap. 6)

Herramienta interna de laboratorio (no sustituye las capturas de frontend):

```bash
go run ./cmd/bench -reps 3 -trees 24
# resultados: docs/bench-run.txt
```

| workers | ms (mediana) | speedup |
|--------:|-------------:|--------:|
| 1 | 1061.8 | 1.00× |
| 2 | 683.1 | 1.55× |
| 4 | 627.7 | 1.69× |
| 8 | 671.2 | 1.58× |

| goroutines | ms (mediana) | speedup |
|-----------:|-------------:|--------:|
| 1 | 4574.2 | 1.00× |
| 2 | 2802.7 | 1.63× |
| 4 | 2701.3 | 1.69× |
| 8 | 2766.3 | 1.65× |
