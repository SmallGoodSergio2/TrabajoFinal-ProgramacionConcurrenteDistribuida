# Entrega TF — Checklist rúbrica CC65

## Impacto social (obligatorio)

**Pregunta:** ¿En qué distritos de Lima y franjas horarias priorizar patrullaje preventivo según la modalidad más probable?

**Cómo lo responde el sistema:**

1. Predicción RF por ubigeo + mes (horizonte a futuro).
2. Mapa de distritos con volumen histórico y modalidad dominante.
3. Medidor / alertas de riesgo según hora y zona.
4. Unidades de referencia por distrito para coordinación operativa.

Beneficia a efectivos PNP y a la ciudadanía vía patrullaje más informado (prevención, no solo reacción).

## Cumplimiento técnico

| Ítem | Cumple | Notas |
|------|--------|-------|
| >1M registros concurrentes | Sí | `internal/dataset` |
| MML distribuido (RF) | Sí | nodos TCP + bagging |
| API coordinadora | Sí | REST + **WebSocket** `/ws` |
| MongoDB + Redis | Sí | métricas / caché predicciones |
| UI SPA | Sí | `web/` + servicio `ui` en Compose |
| Docker Compose | Sí | `docker-compose.yml` (UI+API+nodos+DB) |
| Repo público + Git Flow | Sí | este repositorio |
| Kanban GitHub | Sí | Issues / Project del repo |

## Cómo evaluar en 5 minutos

```bash
docker compose up --build -d
curl -s http://localhost:8080/health
# UI
xdg-open http://localhost:3000   # o el navegador
```

Login → Predicción (distrito Lima) → Cluster (ver nodos; badge WS en vivo).

## Ética / student outcome 4

Datos de denuncias tratados como **reservados**: autenticación JWT, roles, auditoría, cabeceras de seguridad y aviso de uso institucional. El sistema orienta recursos preventivos; no sustituye el criterio policial ni expone datos personales de víctimas.

## Documentos de entrega

- Informe: `docs/INFORME_FINAL.md`
- Experimentos: `docs/EVALUACION_EXPERIMENTAL.md` + `docs/bench-run.txt`
- Guion video/sustentación: `docs/GUION_VIDEO.md`
