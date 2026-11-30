# Guion de exposición — Leonardo & Sergio (partes seguidas)

| Quién | Habla de |
|-------|----------|
| **Sergio** | Intro · Dataset · Topología · Concurrencia · Clúster |
| **Leonardo** | Impacto social · Demo UI · Cierre |

Orden fijo. Si cortan tiempo: después de la **demo (Parte 5)** → **Cierre (Parte 8)**.

---

## Parte 1 — Intro  
**Sergio** · ~40–50 s

> “Buenos días. Somos Sergio y Leonardo, del curso de Programación Concurrente y Distribuida.  
> Presentamos **SOP-RF**: un Random Forest distribuido aplicado a denuncias policiales de Lima Metropolitana.  
> El objetivo técnico es cargar, entrenar y predecir en paralelo sobre un volumen realista, con una API coordinadora y varios nodos.”

---

## Parte 2 — Dataset  
**Sergio** · ~40–60 s

> “El dataset es **DenunciasPoliciales_1000000.csv**: **un millón** de registros válidos.  
> Cada fila aporta ubigeo, tiempo y modalidad, entre otros campos.  
> Eso nos permite entrenar un modelo multiclase y preguntar, por distrito y mes, **qué modalidad es más probable** —base del caso SIDPOL / datos abiertos reformulados para el curso.”

---

## Parte 3 — Topología  
**Sergio** · ~1–1:30 min · *(diagrama o `docker compose ps`)*

> “La topología es en **estrella**.  
> En el centro: la **API coordinadora** en Go, con hub TCP en el puerto **9000**.  
> Alrededor: **cinco nodos ML** que se registran al hub, entrenan y predicen.  
> La **UI** habla solo con la API; la API persiste en **MongoDB** y cachea en **Redis**.  
> Todo sube con **Docker Compose**: UI, API, nodos y bases.  
> Enunciado: Parte **A** carga, Parte **B** bosque distribuido, Parte **C** API e interfaz.”

---

## Parte 4 — Impacto social  
**Leonardo** · ~45–60 s

> “La pregunta de impacto social es: **¿en qué distritos de Lima y en qué franjas horarias priorizar el patrullaje preventivo, según la modalidad más probable?**  
> Con el modelo no repartimos patrullaje a ojo: miramos distrito, tiempo y modalidad dominante.  
> Apoyamos a la PNP y a la ciudadanía con prevención más enfocada; no reemplazamos el criterio policial.”

---

## Parte 5 — Demo operativa  
**Leonardo** · ~2–2:30 min · *(UI :3000 o Vercel)*

> “Demo. Entro con el usuario operativo…  
> **Mapa de Lima**: volumen histórico y modalidad por distrito.  
> Lanzo **predicción**… la API reparte a los nodos y junta los votos.  
> Latencia objetivo: **menos de 100 ms**.  
> **Medidor de riesgo** y **unidades** —DIRINCRI, DIVINCRI, Halcones— para decidir dónde y cuándo patrullar.”

*(Si van mal de tiempo → Cierre Parte 8.)*

---

## Parte 6 — Concurrencia  
**Sergio** · ~1–1:30 min

> “**Parte A:** el millón de filas se carga con workers en goroutines y channels.  
> Bench: ~1 s en serie → ~**0,6 s** con 4 workers (~**1,7×**).  
> **Parte B:** Random Forest con bagging; en clúster cada nodo lleva un subconjunto de árboles.  
> Predicción con **Fan-Out** a los nodos y **Fan-In** de probabilidades.  
> Train local: ~**4,6 s** → ~**2,7 s** al subir goroutines.”

---

## Parte 7 — Clúster y WebSocket  
**Sergio** · ~1–1:30 min · *(Cluster / badge WS; Leonardo deja login `investigacion`)*

> “Acá el **clúster** en vivo: cinco nodos conectados al hub.  
> El **WebSocket** `/ws` manda `cluster_status` sin polling.  
> Investigación entrena, ve historial, exporta y audita.  
> Operativo solo predice: separación de privilegios.”

---

## Parte 8 — Cierre  
**Leonardo** · ~45–60 s

> “Repo público, Git Flow, Issues como Kanban.  
> Informe, evaluación experimental, Compose, OpenAPI, WebSocket y UI.  
> Gracias. ¿Preguntas?”

---

## Parte 9 — Preguntas

| Tema | Quién |
|------|-------|
| Intro / dataset / topología / concurrencia / clúster | **Sergio** |
| Impacto / demo / cierre / entrega | **Leonardo** |

- **¿De dónde el CSV?** (Sergio) — “Un millón de denuncias; datos abiertos / reformulación SIDPOL.”  
- **¿Por qué estrella?** (Sergio) — “Un hub coordina; los nodos entrenan y votan.”  
- **¿Por qué RF?** (Sergio) — “Bagging se reparte fácil por nodos.”  
- **¿Si muere un nodo?** (Sergio) — “El hub sigue con los vivos.”

---

## Orden de turnos

1. **Sergio** — Intro  
2. **Sergio** — Dataset  
3. **Sergio** — Topología  
4. **Leonardo** — Impacto  
5. **Leonardo** — Demo  
6. **Sergio** — Concurrencia  
7. **Sergio** — Clúster  
8. **Leonardo** — Cierre  
9. Preguntas  
