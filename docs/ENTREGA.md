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

## Entregable 3 (TB2) — semana 14 (29/11/2026)

| Requisito | Cumple | Evidencia |
|-----------|--------|-----------|
| FrontEnd Web (UX usuario final) | Sí | `frontend/` · Cap. 5 · Vercel |
| Integración FE ↔ API + seguridad | Sí | JWT, roles, auditoría, ScreenGuard · Issues #14–#15 |
| Evaluación experimental + impacto social | Sí | Cap. 6 · Issue #16 · predicción distrito/mes |
| Documentación / presentación final | Sí | informe Caps. 1–10 · `docs/informe/` · Issue #17 |
| Cambios en GitHub | Sí | rama `feature/entrega-docs-final` |
| Kanban actualizado | Sí | Issues TB2 #14–#17 cerrados + comentarios de entrega |
| Reporte de participación | Sí | `docs/REPORTE_PARTICIPACION.md` |

## Documentos de entrega

- Informe Word TB2: `docs/informe/1ACC0065_TB2_202610_Informe_TB2.docx`
- Informe resumen MD: `docs/INFORME_FINAL.md`
- Experimentos: `docs/EVALUACION_EXPERIMENTAL.md` + `docs/bench-run.txt`
- Guion video/sustentación: `docs/GUION_VIDEO.md`
- Reporte de participación: `docs/REPORTE_PARTICIPACION.md`
- Postman: `docs/SOP-RF.postman_collection.json`
