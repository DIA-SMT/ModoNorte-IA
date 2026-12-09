#!/usr/bin/env bash
# Sitio en nginx y certificado. Se corre UNA vez, como root, después de
# vps-instalar.sh:
#   bash /tmp/vps-nginx.sh
# Paso 6 de la guía de la oficina. El orden importa: primero un sitio sólo por
# HTTP, después el certificado, y recién entonces el bloque 443.
#
# No toca los sitios de los demás proyectos. Lo único compartido es la recarga
# de nginx, y sólo se hace si `nginx -t` da bien; si la configuración final no
# compila, se vuelve a la de HTTP.
set -euo pipefail

PROYECTO=mercado
PUERTO=3027
DOMINIO=mercado.195-35-42-168.nip.io
SITIO=/etc/nginx/sites-available/$PROYECTO

if [ -e "$SITIO" ]; then
  echo "FALLO: ya existe $SITIO"; exit 1
fi

echo ">> 6.1 · Sitio sólo por HTTP"
cat > "$SITIO" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMINIO;

    access_log /var/log/nginx/$PROYECTO.access.log;
    error_log  /var/log/nginx/$PROYECTO.error.log;

    location / {
        proxy_pass http://127.0.0.1:$PUERTO;
    }
}
EOF
ln -s "$SITIO" "/etc/nginx/sites-enabled/$PROYECTO"
if ! nginx -t; then
  rm -f "/etc/nginx/sites-enabled/$PROYECTO" "$SITIO"
  echo "FALLO: nginx -t no pasó; saqué el sitio nuevo y no recargué nada"; exit 1
fi
systemctl reload nginx

echo ">> 6.2 · Certificado"
certbot certonly --nginx -d "$DOMINIO" --non-interactive

echo ">> 6.3 · Sitio definitivo, con HTTPS"
cp "$SITIO" "/root/$PROYECTO.nginx-http.respaldo"
cat > "$SITIO" <<EOF
# Mercado del Norte — Next.js en 127.0.0.1:$PUERTO (pm2-$PROYECTO, usuario $PROYECTO).
server {
    server_name $DOMINIO;
    access_log /var/log/nginx/$PROYECTO.access.log;
    error_log  /var/log/nginx/$PROYECTO.error.log;

    # nginx 1.24: va así. "http2 on;" es sintaxis de 1.25 y acá no compila.
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    ssl_certificate /etc/letsencrypt/live/$DOMINIO/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMINIO/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    client_max_body_size 2M;

    location /_next/static/ {
        alias /srv/$PROYECTO/actual/.next/static/;
        expires 1y;
        access_log off;
    }

    location / {
        proxy_pass http://127.0.0.1:$PUERTO;
        proxy_http_version 1.1;
        proxy_set_header Host              \$host;
        proxy_set_header X-Real-IP         \$remote_addr;
        proxy_set_header X-Forwarded-For   \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Host  \$host;
        proxy_set_header Upgrade           \$http_upgrade;
        proxy_set_header Connection        "upgrade";
    }
}

server {
    listen 80;
    listen [::]:80;
    server_name $DOMINIO;
    return 301 https://$DOMINIO\$request_uri;
}
EOF
if ! nginx -t; then
  cp "/root/$PROYECTO.nginx-http.respaldo" "$SITIO"
  nginx -t && systemctl reload nginx
  echo "FALLO: la configuración con HTTPS no compila; quedó la de HTTP"; exit 1
fi
systemctl reload nginx
rm -f "/root/$PROYECTO.nginx-http.respaldo"
echo "LISTO: https://$DOMINIO"
