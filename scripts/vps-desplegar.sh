#!/usr/bin/env bash
# Despliegue de una versión nueva. Como root en la VPS:
#   bash /tmp/vps-desplegar.sh <sha> [rama]        (rama: main si no se dice)
#
# En orden, y frenando ante el primer problema sin tocar lo que está corriendo:
#   1. clona la rama y verifica que esté en el sha pedido;
#   2. instala y construye en una carpeta nueva;
#   3. respalda la base y aplica las migraciones;
#   4. prueba la versión nueva en el puerto 3029, contra la base real;
#   5. recién entonces cambia el enlace `actual` y reinicia pm2;
#   6. si la versión nueva no responde, vuelve sola a la anterior.
#
# ⚠ Volver atrás revierte el código, no la base. Una migración tiene que
# seguir sirviéndole a la versión anterior: se agregan columnas o tablas, no
# se renombra ni se borra nada que la versión vieja todavía lea.
set -euo pipefail
cd /   # postgres no puede entrar a /root

PROYECTO=mercado
PUERTO=3027
PUERTO_PRUEBA=3029
REPO=https://github.com/DIA-SMT/ModoNorte-IA.git
SHA_ESPERADO=${1:?falta el sha que se quiere desplegar}
RAMA=${2:-main}
RAIZ=/srv/$PROYECTO
RESPALDOS=/srv/respaldos/$PROYECTO
PG=/usr/lib/postgresql/16/bin

codigo() { curl -s -m 20 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$1$2" || true; }

# Espera a que el puerto dé 200 en la portada (estática) y en /beneficios
# (que lee la base): que ande una sola no alcanza.
responde() {
  for _ in $(seq 1 40); do
    sleep 3
    if [ "$(codigo "$1" /)" = "200" ] && [ "$(codigo "$1" /beneficios)" = "200" ]; then return 0; fi
  done
  return 1
}

quien_escucha() {
  ss -ltnp 2>/dev/null | grep ":$PUERTO_PRUEBA " | grep -o "pid=[0-9]*" | head -1 | cut -d= -f2
}

if ss -ltn | grep -q ":$PUERTO_PRUEBA "; then
  echo "FALLO: el $PUERTO_PRUEBA ya está ocupado, y así la prueba le preguntaría a otro servidor:"
  ss -ltnp | grep ":$PUERTO_PRUEBA " || true
  exit 1
fi

cd "$RAIZ"
ANTERIOR=$(readlink -f actual)
VER="versiones/$(date +%Y%m%d-%H%M%S)-${SHA_ESPERADO:0:7}"
NUEVA="$RAIZ/$VER"

echo ">> 1 · Clonar $RAMA"
sudo -H -u "$PROYECTO" git clone --depth 1 --branch "$RAMA" "$REPO" "$VER"
SHA_REAL=$(sudo -H -u "$PROYECTO" git -C "$VER" rev-parse HEAD)
if [ "${SHA_REAL:0:${#SHA_ESPERADO}}" != "$SHA_ESPERADO" ]; then
  echo "FALLO: $RAMA está en $SHA_REAL y se esperaba $SHA_ESPERADO. Producción no se tocó."; exit 1
fi

echo ">> 2 · Instalar y construir"
cd "$NUEVA"
sudo -H -u "$PROYECTO" ln -s ../../compartido/.env .env
sudo -H -u "$PROYECTO" npm ci --no-fund --no-audit
sudo -H -u "$PROYECTO" npm run build

echo ">> 3 · Respaldo de la base y migraciones"
mkdir -p "$RESPALDOS"
chmod 700 "$RESPALDOS"
COPIA="$RESPALDOS/antes-de-$(basename "$VER").dump"
( cd / && umask 077 && sudo -u postgres "$PG/pg_dump" -Fc -d "$PROYECTO" > "$COPIA" )
"$PG/pg_restore" --list "$COPIA" > /dev/null || { echo "FALLO: la copia de la base no se puede leer. Producción no se tocó."; exit 1; }
echo "   copia: $COPIA ($(du -h "$COPIA" | cut -f1))"
cd "$NUEVA"
sudo -H -u "$PROYECTO" npx --no-install prisma migrate deploy

echo ">> 4 · Prueba en el $PUERTO_PRUEBA"
PID_PRUEBA=""
apagar_prueba() {
  # Se apaga por número de proceso y sólo si corre desde la carpeta nueva:
  # Next renombra su proceso, así que un `pkill` por nombre no lo encuentra.
  for pid in $PID_PRUEBA $(quien_escucha); do
    if [ "$(readlink -f "/proc/$pid/cwd" 2>/dev/null)" = "$NUEVA" ]; then kill "$pid" 2>/dev/null || true; fi
  done
  for _ in $(seq 1 15); do ss -ltn | grep -q ":$PUERTO_PRUEBA " || return 0; sleep 1; done
  echo "AVISO: el $PUERTO_PRUEBA sigue ocupado después de apagar la prueba."
}
trap apagar_prueba EXIT
( cd "$NUEVA" && exec sudo -H -u "$PROYECTO" setsid node node_modules/next/dist/bin/next start -p "$PUERTO_PRUEBA" -H 127.0.0.1 ) \
  > "/tmp/prueba-$(basename "$VER").log" 2>&1 < /dev/null &
PID_PRUEBA=$!
if ! responde "$PUERTO_PRUEBA"; then
  echo "FALLO: la versión nueva no responde en el $PUERTO_PRUEBA (/ da $(codigo "$PUERTO_PRUEBA" /), /beneficios da $(codigo "$PUERTO_PRUEBA" /beneficios))."
  tail -20 "/tmp/prueba-$(basename "$VER").log" || true
  echo "Producción no se tocó. Las migraciones ya quedaron aplicadas."
  exit 1
fi
ESCUCHA=$(quien_escucha)
if [ "$(readlink -f "/proc/$ESCUCHA/cwd" 2>/dev/null)" != "$NUEVA" ]; then
  echo "FALLO: el que responde en el $PUERTO_PRUEBA no corre desde la carpeta nueva. Producción no se tocó."; exit 1
fi
echo "   responde 200 en / y en /beneficios"
apagar_prueba
trap - EXIT

echo ">> 5 · Cambio: $ANTERIOR -> $NUEVA"
cd "$RAIZ"
sudo -H -u "$PROYECTO" ln -sfn "$NUEVA" actual
sudo -H -u "$PROYECTO" pm2 restart "$PROYECTO" --update-env > /dev/null
if responde "$PUERTO"; then
  echo "LISTO: $NUEVA"
  echo "Para volver atrás:"
  echo "  cd $RAIZ && sudo -H -u $PROYECTO ln -sfn $ANTERIOR actual && sudo -H -u $PROYECTO pm2 restart $PROYECTO"
  # Quedan las 3 últimas versiones.
  ls -t versiones | tail -n +4 | while read -r vieja; do
    case "$vieja" in ""|*/*|.*) continue ;; esac
    rm -rf "$RAIZ/versiones/$vieja"
  done
  exit 0
fi

echo ">> 6 · NO RESPONDE: vuelvo a $ANTERIOR"
sudo -H -u "$PROYECTO" ln -sfn "$ANTERIOR" actual
sudo -H -u "$PROYECTO" pm2 restart "$PROYECTO" --update-env > /dev/null
if [ "$(sleep 8; codigo "$PUERTO" /)" = "200" ]; then echo "ROLLBACK OK"; else echo "ROLLBACK SIN RESPUESTA: revisar a mano"; fi
exit 1
