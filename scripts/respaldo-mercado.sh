#!/bin/bash
#
# El respaldo diario de MODO NORTE+ (Mercado del Norte), en el servidor propio.
# Calcado de respaldo-agenda.sh. Se instala en /usr/local/bin/ y lo llama
# /etc/cron.d/respaldo-mercado (ver scripts/respaldo-mercado.cron).
#
# QUÉ COPIA
#   · la base "mercado" del Postgres local, entera, con pg_dump en su formato
#     propio: se restaura con pg_restore;
#   · las imágenes que subieron los comercios (/srv/mercado/archivos);
#   · la configuración del servidor que no está en git (.env, pm2, cron, nginx).
#
# QUÉ FALTA
#   · copia fuera del servidor: sin Backblaze configurado, si se pierde el
#     servidor se pierden también estas copias;
#   · aviso si falla: el fallo queda en respaldo.log y en el archivo estado.
#
# POR QUÉ: los comercios, los cupones y los canjes viven sólo en este servidor.
#
# Hay claves del servidor (.env): todo queda sólo para root (umask 077).
#
set -uo pipefail
umask 077
cd /   # el cron arranca en /root, donde el usuario postgres no puede entrar

DESTINO=/srv/respaldos/mercado
ARCHIVOS=/srv/mercado/archivos
CONSERVAR=14                          # cuántas copias diarias se guardan
# El esquema vacío ya pesa unos 20 KB: por debajo de 12 KB algo salió mal.
# Cuando haya comercios reales, subir este mínimo con el tamaño que tenga.
MINIMO_BYTES=12000
# El pg_dump del mismo PostgreSQL que la base (16). El 17 también está
# instalado, pero sus copias no las lee el pg_restore 16.
PG=/usr/lib/postgresql/16/bin

marca=$(date +%Y%m%d-%H%M)
registro="$DESTINO/respaldo.log"
mkdir -p "$DESTINO"

decir() { echo "[$(date +'%F %T')] $*" | tee -a "$registro"; }

fallar() {
  decir "FALLÓ: $1"
  echo "fallo $(date +%F\ %T): $1" > "$DESTINO/estado"
  exit 1
}

decir "empieza el respaldo $marca"

# ── 1. La base ───────────────────────────────────────────────────────────────
base="$DESTINO/mercado-$marca.dump"
sudo -u postgres "$PG/pg_dump" -Fc -d mercado > "$base" 2>>"$registro" || fallar "pg_dump no terminó"
tamano=$(stat -c%s "$base")
[ "$tamano" -ge "$MINIMO_BYTES" ] || fallar "la copia de la base quedó en $tamano bytes, sospechosamente chica"
# Que se pueda leer entera: mejor enterarse hoy que el día que haga falta.
"$PG/pg_restore" --list "$base" > /dev/null 2>>"$registro" || fallar "la copia de la base no se puede leer"
resumen=$(sudo -u postgres psql -X -d mercado -Atc \
  "select (select count(*) from comercios where estado = 'APROBADO') || ' comercios aprobados, '
       || (select count(*) from cupones) || ' cupones, '
       || (select count(*) from canjes where estado = 'CANJEADO') || ' canjes, último cambio '
       || coalesce(to_char(greatest((select max(\"actualizadoEn\") from comercios), (select max(\"actualizadoEn\") from cupones), (select max(\"actualizadoEn\") from canjes))
            at time zone 'UTC' at time zone 'America/Argentina/Tucuman', 'YYYY-MM-DD HH24:MI'), '-')" 2>>"$registro") \
  || fallar "no pude leer el resumen de la base"
decir "base: $(basename "$base"), $(du -h "$base" | cut -f1), $resumen"

# ── 2. Las imágenes ──────────────────────────────────────────────────────────
# Un tar por día. Son pocas y chicas (WebP comprimido): cuando dejen de serlo,
# pasar a rsync --link-dest como en respaldo-turismo.sh.
if [ -d "$ARCHIVOS" ]; then
  tar czf "$DESTINO/archivos-$marca.tar.gz" -C "$(dirname "$ARCHIVOS")" "$(basename "$ARCHIVOS")" 2>>"$registro" \
    || fallar "no pude guardar las imágenes"
  cuantas=$(find "$ARCHIVOS" -type f | wc -l)
  decir "imágenes: $cuantas archivos, $(du -h "$DESTINO/archivos-$marca.tar.gz" | cut -f1)"
else
  cuantas=0
  decir "imágenes: la carpeta $ARCHIVOS no existe; nada que copiar"
fi

# ── 3. La configuración que no está en git ───────────────────────────────────
config=()
for f in srv/mercado/compartido/.env srv/mercado/ecosystem.config.js srv/mercado/.pm2/dump.pm2 \
         etc/systemd/system/pm2-mercado.service etc/nginx/sites-available/mercado \
         etc/cron.d/respaldo-mercado usr/local/bin/respaldo-mercado.sh; do
  [ -e "/$f" ] && config+=("$f")
done
tar czf "$DESTINO/config-$marca.tar.gz" -C / "${config[@]}" 2>>"$registro" \
  || fallar "no pude guardar la configuración"

# ── 4. Retención: se borran las más viejas, nunca la última ──────────────────
# Las copias «antes-de-…» que deja cada despliegue no entran acá: llevan otro
# nombre y se borran a mano cuando ya no hagan falta.
ls -1t "$DESTINO"/mercado-*.dump 2>/dev/null | tail -n +$((CONSERVAR + 1)) | while read -r viejo; do
  decir "borro copia vieja: $(basename "$viejo")"
  rm -f "$viejo"
done
ls -1t "$DESTINO"/archivos-*.tar.gz 2>/dev/null | tail -n +$((CONSERVAR + 1)) | xargs -r rm -f
ls -1t "$DESTINO"/config-*.tar.gz 2>/dev/null | tail -n +$((CONSERVAR + 1)) | xargs -r rm -f

decir "listo: $(basename "$base") — $resumen, $cuantas imágenes, sin copia fuera del servidor"
echo "ok $(date +%F\ %T) $(basename "$base") $(du -h "$base" | cut -f1) · $resumen · $cuantas imágenes · sin copia fuera del servidor" > "$DESTINO/estado"

# ── Cómo se restaura ─────────────────────────────────────────────────────────
#
#   # la base, en una base vacía. La copia es sólo de root: se le pasa por la
#   # entrada estándar, porque pg_restore corre como postgres y no puede abrir
#   # el archivo.
#   cd /srv/mercado && sudo -H -u mercado pm2 stop mercado
#   sudo -u postgres dropdb --if-exists mercado
#   sudo -u postgres createdb -O mercado mercado
#   sudo -u postgres /usr/lib/postgresql/16/bin/pg_restore -d mercado --role=mercado --no-owner \
#     < /srv/respaldos/mercado/mercado-AAAAMMDD-HHMM.dump
#   sudo -H -u mercado pm2 start mercado
#
#   # las imágenes, en su lugar:
#   tar xzf /srv/respaldos/mercado/archivos-AAAAMMDD-HHMM.tar.gz -C /srv/mercado
#
#   # la configuración (.env, pm2, cron, nginx), en sus lugares:
#   tar xzf /srv/respaldos/mercado/config-AAAAMMDD-HHMM.tar.gz -C /
