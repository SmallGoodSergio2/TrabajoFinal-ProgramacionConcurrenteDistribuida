# Front Next.js (React)

App Router + Leaflet. Estilo institucional PNP, una sola pantalla, roles `investigacion` / `policia`.

## Por qué un script

La carpeta del repo está bajo `OWO???`. **Webpack/Next rompe con `?` en la ruta absoluta.**  
`./scripts/dev_frontend.sh` sincroniza este código a `/home/aal1x/repo/pc4-frontend` y levanta el dev server ahí.

## Uso

```bash
# Terminal 1 — API Go
go run ./cmd/api -http=:8080 -tcp=:9000 -data=Dataset/DenunciasPoliciales_1000000.csv

# Terminal 2 — Front
./scripts/dev_frontend.sh
```

Abre **http://localhost:3000**

## Mapbox

Exporta tu token (gratis en https://account.mapbox.com/access-tokens/):

```bash
export NEXT_PUBLIC_MAPBOX_TOKEN=pk....
./scripts/dev_frontend.sh
```

O ponlo en `/home/aal1x/repo/pc4-frontend/.env.local`.

Edita archivos en `frontend/src/` (este repo) y vuelve a correr el script.
