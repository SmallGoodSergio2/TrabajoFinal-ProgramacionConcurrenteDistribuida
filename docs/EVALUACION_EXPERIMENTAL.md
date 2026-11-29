# Evaluación experimental — SOP-RF (CC65)

**Herramienta:** `go run ./cmd/bench -data Dataset/DenunciasPoliciales_1000000.csv`  
**Máquina de medición:** 8 CPU lógicas · Go 1.26 · dataset 1 000 000 filas válidas.

## Parte A — Carga concurrente

| workers | ms (mediana) | speedup |
|--------:|-------------:|--------:|
| 1 | 1061.8 | 1.00× |
| 2 | 683.1 | 1.55× |
| 4 | 627.7 | 1.69× |
| 8 | 671.2 | 1.58× |

**Lectura:** el paralelismo reduce el tiempo de parseo/agregación; el pico útil está cerca de 4 workers (I/O + parsing). Más allá, contención y overhead de sincronización limitan el speedup.

## Parte B — Entrenamiento paralelo (bagging local)

Medición con 16 árboles sobre 173 501 filas de train (prepare 90/10). `GOMAXPROCS=2` en esta corrida (por eso el techo ~1.7×).

| goroutines | ms (mediana) | speedup |
|-----------:|-------------:|--------:|
| 1 | 4574.2 | 1.00× |
| 2 | 2802.7 | 1.63× |
| 4 | 2701.3 | 1.69× |
| 8 | 2766.3 | 1.65× |

**Lectura:** el bosque escala al añadir goroutines hasta saturar los procs disponibles; en clúster Compose (5 nodos) el speedup adicional viene del **bagging distribuido** (árboles por nodo vía TCP).

## Parte C — API / latencia de predicción

- Objetivo: predicción `< 100 ms` (Fan-Out/Fan-In + caché Redis).
- Evidencia operativa: campo `latency_ms` / `under_100ms` en respuesta de `/api/v1/predict`.
- WebSocket `/ws` publica estado de nodos y entrenamiento sin polling HTTP.

## Impacto social (métrica cualitativa)

La evaluación no mide solo speedup: el sistema responde **dónde y cuándo priorizar patrullaje** (distrito + franja) según modalidad probable, reduciendo tiempo de decisión operativa frente a hojas de cálculo o consultas SQL ad hoc.

## Cómo reproducir

```bash
go run ./cmd/bench -reps 3 -trees 24
# o evidencia guardada:
cat docs/bench-run.txt
```
