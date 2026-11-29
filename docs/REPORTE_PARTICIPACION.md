# Reporte de participación — TB2 / Trabajo Final CC65

**Curso:** 1ACC0065 — Programación Concurrente y Distribuida  
**Proyecto:** SOP-RF (Sistema Operativo de Predicción · Random Forest distribuido)  
**Repositorio:** https://github.com/SmallGoodSergio2/TrabajoFinal-ProgramacionConcurrenteDistribuida  
**Fecha de entrega TB2:** 29/11/2026  

## Integrantes

| Integrante | Rol principal en el TF |
|------------|-------------------------|
| Leonardo Bravo (AAL1X) | Backend Go (API/coordinador), clúster Podman, frontend Next.js, informe TB2, evidencias Docker/Postman/Vercel |
| Sergio Andrés (SmallGoodSergio) | Integración PC4/TB2, revisión de entregables, exposición y seguimiento del tablero |

## Distribución de trabajo (PC3 → PC4 → TB2)

| Bloque | Responsable(s) | Evidencia |
|--------|----------------|-----------|
| Parte A — cargador concurrente / limpieza | Equipo | Issues #4, #24 · `cmd/bench` · Cap. 3 del informe |
| Parte B — RF paralelo / nodos TCP | Equipo | Issues #5, #25 · `internal/node`, `internal/rf` · Cap. 4 |
| Parte C — API + Redis/Mongo + WS | Equipo | Issues #10, #11, #26 · `internal/api` · Cap. 4–5 |
| Frontend UX + seguridad JWT/roles | Leonardo / equipo | Issues #14, #15 · `frontend/` · Cap. 5 · Vercel |
| Evaluación experimental + impacto social | Equipo | Issue #16 · Cap. 6 · predicción por distrito/mes |
| Docker/Podman Compose + Containerfile | Equipo | Issue #12 · Figs. 41–43b · `docker-compose.yml` |
| Informe final + guion / presentación | Equipo | Issue #17 · informe TB2 · `docs/GUION_VIDEO.md` |
| Kanban GitHub (Issues + labels) | Equipo | Issues PC3/PC4/TB2 cerrados en el tablero |

## Cumplimiento del Entregable 3 (TB2)

| Requisito | Estado |
|-----------|--------|
| Desarrollo FrontEnd Web (UX usuario final) | Cumplido — mapa, predicción, cluster, entrenar, exportar, auditoría |
| Integración FE ↔ API concentradora + políticas de seguridad | Cumplido — JWT, roles, auditoría, cabeceras, ScreenGuard |
| Evaluación experimental (pruebas + impacto social) | Cumplido — Cap. 6 + pregunta de patrullaje por distrito/mes |
| Documentación y presentación final (PC3/PC4 + correcciones) | Cumplido — informe unificado Caps. 1–10 |
| Cambios en GitHub | Cumplido — rama `feature/entrega-docs-final` / merges a `develop` |
| Tablero Kanban actualizado | Cumplido — issues TB2 #14–#17 y partes A/B/C cerrados |
| Reporte de participación | Cumplido — este documento |

## Pregunta de impacto social (atendida por el sistema)

> ¿En qué distritos de Lima y en qué meses priorizar el patrullaje preventivo según la modalidad más probable?

El frontend y la API responden con predicción por ubigeo/año/mes, mapa de riesgo y unidades de referencia.

## Declaración

Los integrantes participaron de forma continua en diseño, implementación, pruebas y documentación del Trabajo Final. La bitácora de commits e Issues del repositorio respalda la contribución individual y colaborativa.
