#!/usr/bin/env bash
# Primera instalación en la VPS. Se corre UNA vez, como root:
#   bash /tmp/vps-instalar.sh <sha-de-main>
# Sigue la guía de la oficina («Migrar proyectos a la VPS»), pasos 1, 3, 4 y 5.
# Los pasos 2 y 9 (base de datos y respaldo) no aplican: el sitio no tiene base.
# El sitio en nginx y el certificado van aparte, en vps-nginx.sh.
#
# Para los despliegues siguientes está vps-desplegar.sh.
set -euo pipefail

PROYECTO=mercado
PUERTO=3027
REPO=https://github.com/DIA-SMT/ModoNorte-IA.git
DOMINIO=mercado.195-35-42-168.nip.io
SHA_ESPERADO=${1:?falta el sha de main que se quiere desplegar}
RAIZ=/srv/$PROYECTO

echo ">> 0 · El puerto $PUERTO tiene que estar libre y sin reservar"
if ss -ltn | grep -q ":$PUERTO "; then
  echo "FALLO: ya hay algo escuchando en el $PUERTO"; exit 1
fi
if grep -rnE "\b$PUERTO\b" /etc/nginx/sites-available /srv/*/ecosystem.config.js 2>/dev/null; then
  echo "FALLO: el $PUERTO figura reservado en la configuración de arriba"; exit 1
fi
if id "$PROYECTO" >/dev/null 2>&1 || [ -e "$RAIZ" ]; then
  echo "FALLO: ya existe el usuario o la carpeta $RAIZ. Esto es para la primera vez."; exit 1
fi

echo ">> 1 · Usuario de sistema y carpetas"
adduser --system --group --home "$RAIZ" --shell /bin/bash "$PROYECTO"
mkdir -p "$RAIZ"/{versiones,compartido,registros}
chown -R "$PROYECTO:$PROYECTO" "$RAIZ"
# 751: nginx (www-data) tiene que poder atravesar la carpeta para servir
# .next/static, aunque no pueda listarla.
chmod 751 "$RAIZ"
chmod 750 "$RAIZ/compartido"

echo ">> 3 · Variables de entorno (sin secretos: sólo la dirección pública)"
install -o "$PROYECTO" -g "$PROYECTO" -m 600 /dev/null "$RAIZ/compartido/.env"
cat > "$RAIZ/compartido/.env" <<EOF
NODE_ENV="production"
NEXT_PUBLIC_APP_URL="https://$DOMINIO"
EOF

echo ">> 4 · Clonar, instalar y construir"
# Siempre desde la carpeta del proyecto: `sudo -u` conserva la carpeta actual
# y el usuario del proyecto no puede entrar a /root (la trampa del EACCES).
cd "$RAIZ"
VER="versiones/$(date +%Y%m%d-%H%M%S)-${SHA_ESPERADO:0:7}"
sudo -H -u "$PROYECTO" git clone --depth 1 "$REPO" "$VER"
SHA_REAL=$(sudo -H -u "$PROYECTO" git -C "$VER" rev-parse HEAD)
if [ "${SHA_REAL:0:${#SHA_ESPERADO}}" != "$SHA_ESPERADO" ]; then
  echo "FALLO: main está en $SHA_REAL y se esperaba $SHA_ESPERADO"; exit 1
fi
cd "$RAIZ/$VER"
sudo -H -u "$PROYECTO" ln -s ../../compartido/.env .env
sudo -H -u "$PROYECTO" npm ci --no-fund --no-audit
sudo -H -u "$PROYECTO" npm run build
cd "$RAIZ"
sudo -H -u "$PROYECTO" ln -sfn "$RAIZ/$VER" actual

echo ">> 5 · pm2 y arranque automático"
cat > "$RAIZ/ecosystem.config.js" <<EOF
module.exports = {
  apps: [{
    name: "$PROYECTO",
    cwd: "$RAIZ/actual",
    script: "node_modules/next/dist/bin/next",
    // -H: sólo en 127.0.0.1. Sin eso, next escucha en todas las interfaces.
    args: "start -p $PUERTO -H 127.0.0.1",
    env: { NODE_ENV: "production" },
    max_memory_restart: "700M",
    error_file: "$RAIZ/registros/error.log",
    out_file: "$RAIZ/registros/salida.log",
  }],
};
EOF
chown "$PROYECTO:$PROYECTO" "$RAIZ/ecosystem.config.js"

sudo -H -u "$PROYECTO" pm2 start "$RAIZ/ecosystem.config.js"
sudo -H -u "$PROYECTO" pm2 save
# El demonio que quedó de arrancarlo a mano se apaga antes de pasarle el
# control a systemd; si no, el servicio falla con «Can't open PID file».
sudo -H -u "$PROYECTO" pm2 kill
pm2 startup systemd -u "$PROYECTO" --hp "$RAIZ" >/dev/null
systemctl enable --now "pm2-$PROYECTO"

echo ">> Espero que responda en 127.0.0.1:$PUERTO"
for _ in $(seq 1 30); do
  sleep 2
  if [ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PUERTO/")" = "200" ]; then
    echo ">> responde 200"
    ss -ltnp | grep ":$PUERTO "
    systemctl is-active "pm2-$PROYECTO"
    echo "LISTO: $RAIZ/$VER"
    exit 0
  fi
done
echo "FALLO: no responde. Ver $RAIZ/registros/error.log"
exit 1
