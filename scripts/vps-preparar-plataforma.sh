#!/usr/bin/env bash
# Prepara la VPS para MODO NORTE+. Se corre UNA vez, como root, antes del
# primer despliegue de la plataforma:
#   bash /tmp/vps-preparar-plataforma.sh
#
# Hasta acá el sitio era estático. La plataforma necesita cuatro cosas que no
# están en git y que este script deja listas:
#   1. la base de datos `mercado` en el PostgreSQL 16 local;
#   2. las variables nuevas en /srv/mercado/compartido/.env;
#   3. la carpeta de imágenes, fuera de las versiones;
#   4. nginx: tope de subida y la carpeta de imágenes.
#
# No toca el código que está corriendo ni reinicia la aplicación: eso lo hace
# vps-desplegar.sh. Se niega a correr dos veces.
set -euo pipefail
umask 077
cd /   # postgres no puede entrar a /root

PROYECTO=mercado
RAIZ=/srv/$PROYECTO
ENV=$RAIZ/compartido/.env
ARCHIVOS=$RAIZ/archivos
SITIO=/etc/nginx/sites-available/$PROYECTO

[ -d "$RAIZ" ] && [ -f "$ENV" ] || { echo "FALLO: falta $RAIZ o su .env. Primero va vps-instalar.sh."; exit 1; }
if grep -q '^DATABASE_URL=' "$ENV"; then
  echo "FALLO: el .env ya tiene DATABASE_URL. Esto ya se corrió."; exit 1
fi
if sudo -u postgres psql -Atc "select 1 from pg_roles where rolname='$PROYECTO'" | grep -q 1 \
  || sudo -u postgres psql -Atc "select 1 from pg_database where datname='$PROYECTO'" | grep -q 1; then
  echo "FALLO: ya existe el rol o la base «$PROYECTO» en PostgreSQL."; exit 1
fi

echo ">> 1 · Base de datos"
sudo -u postgres createuser "$PROYECTO"
sudo -u postgres createdb -O "$PROYECTO" "$PROYECTO"
# La clave nace acá y no sale de acá: va por una tubería (no como argumento,
# que se vería en `ps`) y queda sólo en el .env, que lee nada más que el
# usuario del proyecto. En hexadecimal para que entre en la URL sin escapar.
CLAVE=$(openssl rand -hex 24)
printf "ALTER ROLE \"%s\" WITH PASSWORD '%s';\n" "$PROYECTO" "$CLAVE" | sudo -u postgres psql -q

echo ">> 2 · Variables de entorno"
cp -p "$ENV" "$ENV.antes-de-la-plataforma"
SECRETO=$(openssl rand -base64 48 | tr -d '\n\r')
cat >> "$ENV" <<EOF

# --- MODO NORTE+ (agregado por vps-preparar-plataforma.sh) ---
DATABASE_URL="postgresql://$PROYECTO:$CLAVE@127.0.0.1:5432/$PROYECTO"
DIRECT_URL="postgresql://$PROYECTO:$CLAVE@127.0.0.1:5432/$PROYECTO"
# Firma las sesiones. Cambiarlo cierra la sesión de todo el mundo.
SESION_SECRETO="$SECRETO"
# Dónde se guardan las imágenes que suben los comercios, y con qué prefijo se
# piden. Van de la mano: nginx sirve esa carpeta en esa ruta.
ALMACENAMIENTO_LOCAL="$ARCHIVOS"
NEXT_PUBLIC_ARCHIVOS_URL="/archivos"
# El ingreso de vecinos y comerciantes. Se prende recién cuando DITEC registre
# la aplicación con el dominio definitivo.
CIDITUC_INGRESO_HABILITADO="false"
EOF
unset CLAVE SECRETO
chown "$PROYECTO:$PROYECTO" "$ENV" "$ENV.antes-de-la-plataforma"
chmod 600 "$ENV" "$ENV.antes-de-la-plataforma"

echo ">> 3 · Carpeta de imágenes"
# Hermana de `compartido`, como en FerIA, y no adentro: `compartido` es 750 y
# nginx (www-data) no podría atravesarla para servir las fotos.
mkdir -p "$ARCHIVOS"
chown "$PROYECTO:$PROYECTO" "$ARCHIVOS"
chmod 755 "$ARCHIVOS"

echo ">> 4 · nginx"
cp -p "$SITIO" "/root/$PROYECTO.nginx.antes-de-la-plataforma"
# 12M: Next acepta formularios de hasta 8 MB (dos imágenes de 5 MB como
# máximo, más los campos). Con los 2M de antes, nginx cortaba primero.
sed -i 's/client_max_body_size 2M;/client_max_body_size 12M;/' "$SITIO"
if ! grep -q 'location /archivos/' "$SITIO"; then
  # Las imágenes las sirve nginx desde el disco, sin molestar a Node. La
  # aplicación también sabe servirlas (/archivos/[...ruta]) y esa ruta no
  # sobra: el optimizador de next/image le pide el original al propio Next.
  # Los dos buckets (comercios y cupones) son públicos: no hay nada que negar.
  sed -i "s|^    location /_next/static/ {|    location /archivos/ {\n        alias $ARCHIVOS/;\n        try_files \$uri =404;\n        expires 1y;\n        add_header Cache-Control \"public, immutable\";\n        add_header X-Content-Type-Options \"nosniff\";\n        access_log off;\n    }\n\n    location /_next/static/ {|" "$SITIO"
fi
if ! nginx -t; then
  cp -p "/root/$PROYECTO.nginx.antes-de-la-plataforma" "$SITIO"
  echo "FALLO: nginx -t no pasó; volví al sitio anterior y no recargué nada."; exit 1
fi
systemctl reload nginx

echo "LISTO. Sigue vps-desplegar.sh."
grep -c '' "$ENV" | sed 's/^/  líneas en el .env: /'
grep -n -E 'client_max_body_size|location /archivos/' "$SITIO"
