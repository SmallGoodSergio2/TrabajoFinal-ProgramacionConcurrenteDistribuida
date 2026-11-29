# Guion video / sustentación (3–5 min)

> Grabar pantalla + voz. No sustituye la sustentación oral, pero cubre el deliverable de video.

## 0:00–0:30 — Contexto

- Caso 2 SIDPOL / denuncias urbanas Lima.
- Pregunta social: **dónde y cuándo priorizar patrullaje** según modalidad probable.
- Stack: Go concurrente + clúster TCP + Compose + UI.

## 0:30–1:30 — Levantar y arquitectura

1. Mostrar `docker compose ps` (api, 5 nodos, mongo, redis, ui).
2. Diagrama mental: UI → API → nodos; Mongo/Redis.
3. Abrir http://localhost:3000 (o Vercel + túnel).

## 1:30–2:30 — Demo operativa

1. Login `policia` / rol operativo.
2. Mapa Lima + predicción por distrito (ubigeo).
3. Señalar `latency_ms` / under 100 ms si aparece.
4. Medidor / alertas de riesgo y unidades.

## 2:30–3:30 — Concurrencia / clúster

1. Login admin `investigacion` → pestaña Cluster / Train.
2. Badge **WebSocket** conectado; nodos vivos.
3. (Opcional) disparar train corto o mostrar historial de runs.
4. Mencionar speedup Parte A/B (`docs/EVALUACION_EXPERIMENTAL.md`).

## 3:30–4:30 — Ética y cierre

- Datos reservados, JWT, roles, auditoría.
- El sistema **asesora** patrullaje preventivo; no reemplaza criterio PNP.
- Repo público + Git Flow + Issues.

## Checklist de toma

- [ ] Compose arriba antes de grabar
- [ ] Dataset montado / modelo listo (o train previo)
- [ ] Micrófono + resolución 1080p
- [ ] Subir video al drive/aula virtual y pegar link en issue #17
