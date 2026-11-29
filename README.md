# CC65 · Trabajo Final — SOP-RF (Denuncias PNP)

**Curso:** Programación Concurrente y Distribuida (CC65)  
**Caso:** Nº 2 — Análisis y clasificación de delitos y faltas urbanas (SIDPOL / datos abiertos)  
**Algoritmo:** Random Forest distribuido (bagging / data parallelism)  
**Stack:** Go · Docker Compose · MongoDB · Redis · SPA web · WebSocket

## Pregunta de impacto social

> **¿En qué distritos de Lima Metropolitana y en qué franjas horarias conviene priorizar el patrullaje preventivo, según la modalidad delictiva más probable?**

El sistema responde esa pregunta con predicción multiclase por ubigeo/mes, mapa operativo, medidor de riesgo horario y unidades de cobertura (DIRINCRI / DIVINCRI / Halcones).

## Arquitectura (Partes A → B → C)

| Parte | Qué hace | Dónde |
|-------|----------|--------|
| **A** Cargador concurrente | >1M filas con goroutines/channels | `internal/dataset` |
| **B** Entrenamiento distribuido | Subconjuntos de árboles por nodo TCP | `internal/rf`, `internal/node`, `internal/coordinator` |
| **C** API + UI | REST + WebSocket, Mongo/Redis, SPA | `cmd/api`, `web/`, Compose |

```
[UI :3000] ──► [API :8080] ──TCP :9000──► [nodo-1 … nodo-5]
                   │
              Mongo + Redis
```

## Levantar con Docker Compose

```bash
docker compose up --build -d
```

Servicios:

| URL | Servicio |
|-----|----------|
| http://localhost:3000 | **UI** (SPA + proxy API/WS) |
| http://localhost:8080 | API / también sirve `/app/` |
| http://localhost:8080/swagger/ | OpenAPI |
| http://localhost:8080/ws | WebSocket estado del cluster |
| http://localhost:8080/health | Salud |

Credenciales demo:

- `investigacion` / `PNP-Inv-2026!` (admin: train, export, audit)
- `policia` / `PNP-Pol-2026!` (operativo: mapa y predicción)

Parar:

```bash
docker compose down
```

Alternativa Podman: `podman-compose up -d` o `./scripts/run_local.sh`.

## Git Flow

- `main` — estable
- `develop` — integración
- `feature/*` — trabajo (cargador, RF, API, UI)
- `release/*` — cortes de entrega

Kanban: GitHub Projects / Issues del repositorio (etiquetas `parte-A`, `parte-B`, `parte-C`, `docs`).

## Evidencia de concurrencia

- Carga CSV paralela (`-workers`)
- Entrenamiento RF multi-goroutine y multi-nodo
- Fan-Out / Fan-In de predicción en el hub
- Benchmarks en `cmd/bench` y rama `feature/benchmark-speedup`

## Dataset

`Dataset/DenunciasPoliciales_1000000.csv` (≥ 1 000 000 registros) — portal de datos abiertos / reformulación SIDPOL académica.

## Documentación adicional

| Doc | Contenido |
|-----|-----------|
| `docs/ENTREGA.md` | Checklist rúbrica + impacto social |
| `docs/INFORME_FINAL.md` | Informe técnico de entrega |
| `docs/EVALUACION_EXPERIMENTAL.md` | Speedup carga / train |
| `docs/GUION_VIDEO.md` | Guion video y sustentación |
| `docs/bench-run.txt` | Salida cruda de `cmd/bench` |
