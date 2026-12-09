#!/usr/bin/env bash
# Despliegues siguientes (paso 8 de la guía). Como root en la VPS:
#   bash /tmp/vps-desplegar.sh <sha-de-main>
# Clona main, construye en una carpeta nueva, pasa el enlace `actual` y recarga
# pm2. Si la versión nueva no responde, vuelve sola a la anterior.
set -euo pipefail

PROYECTO=mercado
PUERTO=3027
REPO=https://github.com/DIA-SMT/ModoNorte-IA.git
SHA_ESPERADO=${1:?falta el sha de main que se quiere desplegar}
RAIZ=/srv/$PROYECTO

responde() {
  for _ in $(seq 1 30); do
    sleep 2
    [ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PUERTO/")" = "200" ] && return 0
  done
  return 1
}

cd "$RAIZ"
ANTERIOR=$(readlink -f actual)
VER="versiones/$(date +%Y%m%d-%H%M%S)-${SHA_ESPERADO:0:7}"

sudo -H -u "$PROYECTO" git clone --depth 1 "$REPO" "$VER"
SHA_REAL=$(sudo -H -u "$PROYECTO" git -C "$VER" rev-parse HEAD)
if [ "${SHA_REAL:0:${#SHA_ESPERADO}}" != "$SHA_ESPERADO" ]; then
  echo "FALLO: main está en $SHA_REAL y se esperaba $SHA_ESPERADO. Producción no se tocó."; exit 1
fi
cd "$RAIZ/$VER"
sudo -H -u "$PROYECTO" ln -s ../../compartido/.env .env
sudo -H -u "$PROYECTO" npm ci --no-fund --no-audit
sudo -H -u "$PROYECTO" npm run build

cd "$RAIZ"
echo ">> Cambio: $ANTERIOR -> $RAIZ/$VER"
sudo -H -u "$PROYECTO" ln -sfn "$RAIZ/$VER" actual
sudo -H -u "$PROYECTO" pm2 reload "$PROYECTO"
if responde; then
  echo "LISTO. Para volver atrás:"
  echo "  cd $RAIZ && sudo -H -u $PROYECTO ln -sfn $ANTERIOR actual && sudo -H -u $PROYECTO pm2 reload $PROYECTO"
  # Quedan las 3 últimas versiones.
  ls -t versiones | tail -n +4 | while read -r vieja; do
    case "$vieja" in ""|*/*|.*) continue ;; esac
    rm -rf "$RAIZ/versiones/$vieja"
  done
  exit 0
fi

echo ">> NO RESPONDE: vuelvo a $ANTERIOR"
sudo -H -u "$PROYECTO" ln -sfn "$ANTERIOR" actual
sudo -H -u "$PROYECTO" pm2 reload "$PROYECTO"
responde && echo "ROLLBACK OK" || echo "ROLLBACK SIN RESPUESTA: revisar a mano"
exit 1
