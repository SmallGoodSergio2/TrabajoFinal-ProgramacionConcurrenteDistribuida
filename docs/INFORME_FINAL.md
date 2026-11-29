# Informe final — Caso 2 SIDPOL / SOP-RF

**Curso:** Programación Concurrente y Distribuida (CC65)  
**Repositorio:** [SmallGoodSergio2/TrabajoFinal-ProgramacionConcurrenteDistribuida](https://github.com/SmallGoodSergio2/TrabajoFinal-ProgramacionConcurrenteDistribuida)  
**Ramas:** Git Flow (`main`, `develop`, `feature/*`, `release/*`)

## 1. Problema e impacto social

**Pregunta rectora:** ¿En qué distritos de Lima Metropolitana y en qué franjas horarias conviene priorizar el patrullaje preventivo, según la modalidad delictiva más probable?

El sistema orienta recursos (DIRINCRI / DIVINCRI / Halcones) con predicción multiclase por ubigeo y mes, mapa operativo y medidor de riesgo. Beneficia a la PNP (decisión más rápida) y a la ciudadanía (prevención). No sustituye el criterio policial ni expone datos personales de víctimas.

## 2. Arquitectura

```
UI (:3000 nginx / Next) → API REST+WS (:8080) → Hub TCP (:9000) → Nodos RF (×5)
                              ↓
                        MongoDB + Redis
```

| Parte | Tecnología | Evidencia |
|-------|------------|-----------|
| A | Goroutines/channels, CSV ≥1M | `internal/dataset`, `cmd/bench` |
| B | Random Forest bagging multi-nodo | `internal/rf`, `internal/node`, `internal/coordinator` |
| C | API + UI + Compose | `cmd/api`, `web/`, `frontend/`, `docker-compose.yml` |

## 3. Concurrencia y distribución

- **Carga:** workers paralelos sobre el CSV (Parte A).
- **Entrenamiento:** árboles en paralelo local y por nodos TCP (Parte B).
- **Predicción:** Fan-Out / Fan-In en el hub; caché Redis; latencia objetivo &lt; 100 ms.
- **Estado en vivo:** WebSocket `/ws` (`cluster_status`).

## 4. Seguridad y ética (student outcome 4)

- JWT + roles (`investigacion` admin / `policia` operativo).
- Auditoría de acciones sensibles; cabeceras de seguridad; ScreenGuard en UI.
- Dataset tratado como reservado / uso institucional académico.

## 5. Despliegue

```bash
docker compose up --build -d
# UI http://localhost:3000 · API http://localhost:8080 · Swagger /swagger/
```

Alternativa: Podman (`podman-compose.yml`) · front público en Vercel · API vía túnel Cloudflare para demo remota.

## 6. Evaluación experimental

Ver `docs/EVALUACION_EXPERIMENTAL.md` y `docs/bench-run.txt` (speedup carga y train).

## 7. Kanban / trazabilidad

Issues GitHub etiquetados `PC3` / `PC4` / `TB2` / `parte-A|B|C` / `docs`. Tablero operativo vía Issues del repositorio.

## 8. Conclusiones

Se cumple el enunciado A→B→C con evidencia de paralelismo, clúster real, persistencia, UI y pregunta de impacto social explícita. Pendiente solo la **grabación/video oral** y la **sustentación en aula** (guion en `docs/GUION_VIDEO.md`).
