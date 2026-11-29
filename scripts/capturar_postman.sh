#!/usr/bin/env bash
# Captura REAL de la ventana Postman (una por Enter).
# Uso:
#   1) En Postman: Agree and Continue (cierra Agent Mode)
#   2) Environment con baseUrl=http://127.0.0.1:8080
#   3) Abrí un request de CC65, pulsás Send, ves el 200
#   4) Volvé a esta terminal y Enter
set -euo pipefail
OUT="${1:-/home/aal1x/repo/OWO???/informe_evidencias/postman_real}"
mkdir -p "$OUT"
WID=$(wmctrl -lx | awk '/postman.Postman/{print $1; exit}')
if [[ -z "${WID:-}" ]]; then
  echo "Postman no está abierto. Abrilo y reintentá."
  exit 1
fi

names=(health nodes classes login predict train train_runs predictions)
echo "Ventana Postman: $WID"
echo "Por cada endpoint: Send en Postman → Enter aquí."
i=1
for name in "${names[@]}"; do
  read -r -p "[$i/${#names[@]}] ¿Listo $name? (Enter captura / s=saltar / q=salir) " ans || true
  [[ "${ans:-}" == "q" ]] && break
  [[ "${ans:-}" == "s" ]] && { ((i++)); continue; }
  wmctrl -i -a "$WID" || true
  sleep 0.3
  dest="$OUT/REAL_POSTMAN_${name}.png"
  import -window "$WID" "$dest"
  echo "  → $dest ($(stat -c%s "$dest") bytes)"
  ((i++)) || true
done
echo "Listo. Archivos en $OUT/REAL_POSTMAN_*.png"
ls -la "$OUT"/REAL_POSTMAN_*.png 2>/dev/null || true
