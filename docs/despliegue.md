# Despliegue en la VPS

El sitio corre en la VPS de la oficina desde el 9/12/2026 y la plataforma
MODO NORTE+ desde el 11/12/2026, con la convención de la guía «Migrar proyectos
a la VPS».

| Qué | Valor |
|---|---|
| Dirección | https://mercado.195-35-42-168.nip.io (provisoria) |
| Usuario y carpeta | `mercado`, `/srv/mercado` |
| Puerto | 3027, sólo en `127.0.0.1`. El 3029 queda reservado para la prueba de cada despliegue |
| Proceso | pm2 `mercado`, levantado por el servicio `pm2-mercado` de systemd |
| Base de datos | `mercado`, en el PostgreSQL 16 local (la de desarrollo es `mercado_dev`) |
| Imágenes subidas | `/srv/mercado/archivos`, servidas por nginx en `/archivos/` |
| Sitio de nginx | `/etc/nginx/sites-available/mercado` |
| Certificado | Let's Encrypt, se renueva solo con certbot |
| Variables | `/srv/mercado/compartido/.env` (ver `.env.example`) |
| Respaldo | `/usr/local/bin/respaldo-mercado.sh`, todos los días a las 9:00, en `/srv/respaldos/mercado` |

Se despliega `main` (desde el 11/12/2026 tiene la plataforma completa). El
segundo argumento del script sirve para desplegar otra rama.

## Desplegar una versión nueva

Con los cambios ya subidos, desde la máquina que tiene el acceso SSH:

```bash
scp scripts/vps-desplegar.sh feria-vps:/tmp/
ssh feria-vps 'cd / && setsid nohup bash /tmp/vps-desplegar.sh <sha> > /tmp/mercado-desplegar.log 2>&1 < /dev/null &'
ssh feria-vps 'tail -f /tmp/mercado-desplegar.log'   # hasta «LISTO» o «FALLO»
```

Va desprendido porque el build tarda y un ssh cortado lo mataba a la mitad. El
script, en orden: clona y verifica el sha, instala y construye en una carpeta
nueva, **respalda la base**, aplica las migraciones, **prueba la versión nueva
en el 3029 contra la base real** y recién entonces cambia el enlace `actual` y
reinicia pm2. Si la versión nueva no responde, vuelve sola a la anterior. Deja
las tres últimas versiones en disco e imprime el comando para volver atrás.

Después hay que mirar el sitio desde afuera: que la portada dé 200 no alcanza.

**Volver atrás revierte el código, no la base.** Una migración tiene que
seguir sirviéndole a la versión anterior: se agregan columnas o tablas, no se
renombra ni se borra nada que la versión vieja todavía lea. La copia de antes
de cada despliegue queda en `/srv/respaldos/mercado/antes-de-<versión>.dump`.

## Cuenta de administración

No hay ninguna creada. Se crea en el servidor, y la contraseña la escribe quien
la va a usar: no va en la línea de comandos (se vería en `ps` y en el
historial).

```bash
ssh feria-vps
cd /srv/mercado/actual
read -s -p "Contraseña nueva: " PASSWORD_ADMIN && export PASSWORD_ADMIN && echo
sudo -E -H -u mercado npm run db:admin -- alguien@smt.gob.ar --nombre "Nombre que se ve en el panel"
unset PASSWORD_ADMIN
```

Con `--documento <CUIL>` esa persona va a poder entrar también por CiDiTuc
cuando esté habilitado. Para cambiar una contraseña, `npm run db:clave` de la
misma forma, con `PASSWORD_NUEVA`.

## Cuentas de comerciantes

Mientras el ingreso con CiDiTuc no esté habilitado, la cuenta de cada
comerciante la crea la administración desde `/admin/cuentas`: nombre, correo y,
si se quiere, el CUIL (para que después pueda entrar por CiDiTuc a la misma
cuenta). El sistema genera una clave temporal y la muestra **una sola vez**;
la persona tiene que cambiarla la primera vez que entra y hasta entonces no
puede hacer otra cosa. Desde la misma pantalla se le restablece si la pierde.
Los vecinos no tienen cuentas con contraseña: esperan a CiDiTuc.

Volver a una versión anterior a ésta, una vez creadas cuentas, tiene dos
efectos: su pantalla de Actividad falla (no conoce las acciones nuevas) y deja
de exigir el cambio de la clave temporal.

## Accesos de demostración

Para probar todo en producción entrando con un clic a una cuenta de prueba de
cada tipo. **Apagados por defecto.** Los botones sólo aparecen en el navegador
que antes abrió un enlace secreto, y todo vence solo en una fecha. El porqué de
cada barrera está en `.env.example` y en `src/lib/demo.ts`; el antecedente es
FerIA, donde un panel así quedó abierto semanas.

**Prender** (en el servidor):

```bash
ssh feria-vps
# 1. Las dos variables, en /srv/mercado/compartido/.env
#      DEMO_LLAVE="<openssl rand -hex 32>"
#      DEMO_VENCE="2026-12-28T23:59:00-03:00"    # con zona; a 31 días como mucho
# 2. Las cuentas y su local (sin --si sólo dice qué haría)
cd /srv/mercado/actual
sudo -H -u mercado npm run db:demo -- --si
# 3. Que el proceso lea las variables
sudo -H -u mercado pm2 restart mercado --update-env
```

Son variables de **ejecución**, no de compilación: no llevan `NEXT_PUBLIC_`, se
leen en cada pedido y en el build no queda nada de ellas. Alcanza con reiniciar
pm2; no hace falta desplegar de nuevo.

El enlace es `https://<dominio>/demo/<DEMO_LLAVE>`. Quien lo abre va a
`/ingresar` y ve el bloque «Accesos de demostración» durante 12 horas en ese
navegador; pasadas las 12 horas se cierra también la sesión de demostración
que tenga abierta, y hay que abrir el enlace otra vez. **Es una credencial de administración**:
se pasa por un canal privado, a personas, no a grupos. Con la llave equivocada
—o con todo apagado— esa dirección responde el mismo 404 que cualquier otra que
no existe.

Mientras existan, el «Local de demostración» y su cupón publicado **se ven en
el sitio** (`/locales`, `/beneficios`), con el cartel de ejemplo.

**Lo que el administrador de demostración no puede hacer:**

- Crear cuentas de comerciante ni restablecer claves (ve `/admin/cuentas`,
  pero las dos acciones responden «No disponible en la demostración»).
- Decidir sobre lo que no es de ejemplo: aprobar, rechazar, suspender, reabrir,
  pausar y reanudar sólo andan sobre locales marcados `esEjemplo` (los del
  seed, el «Local de demostración» y los que dé de alta una cuenta de
  demostración, que nacen marcados) y sobre sus cupones.
- Leer datos personales de lo que no es de ejemplo: responsable, CUIT y cuenta
  de un comercio real, nombres de vecinos reales en canjes y la lista de
  cuentas de comerciantes reales dicen «Oculto en la demostración».

Lo que sí decide queda en `/admin/actividad` con el nombre «Administración de
demostración».

**Apagar:** borrar las dos variables y reiniciar pm2, o no hacer nada y dejar
que venza. En los dos casos dejan de valer el enlace, los botones y las
sesiones abiertas con cuentas de demostración. Las variables vencidas conviene
borrarlas igual (el log lo recuerda).

```bash
sudo -H -u mercado npm run db:demo -- --reiniciar --si   # borra sólo los canjes de prueba
sudo -H -u mercado npm run db:demo -- --quitar           # muestra qué borraría
sudo -H -u mercado npm run db:demo -- --quitar --si      # borra las cuentas, el local y lo suyo
```

`--quitar` lista antes las decisiones que el administrador de demostración
haya tomado sobre comercios o cupones que no son los suyos (los de ejemplo del
seed; sobre los reales no puede decidir): borrar la cuenta borra el renglón de
Actividad, no deshace la decisión. Hay que revisarlas a mano.

**Si el enlace se filtra:** cambiar `DEMO_LLAVE` (o borrar las dos variables)
y reiniciar pm2. Eso invalida en el acto las activaciones de todos los
navegadores y, con ellas, las sesiones de demostración ya abiertas. Por las
dudas, `npm run db:demo -- --cerrar-sesiones --si` las cierra también en la
base. Después, mirar `/admin/actividad` por lo que haya hecho «Administración de
demostración». La llave queda escrita en el log de acceso de nginx (va en la
dirección): usar una nueva en cada demostración.

## Datos de ejemplo

La base de producción tiene los 8 comercios de ejemplo, cargados a pedido el
11/12/2026 con `PERMITIR_SEED_EN_PROD=si npm run db:seed`. Están marcados
(`esEjemplo`), el sitio los muestra con el cartel de ejemplo y, en cuanto haya
un comercio real aprobado, dejan de contar en `/datos`. Conviene borrarlos
cuando se sume el primer local real.

## Respaldo

`respaldo-mercado.sh` copia la base, las imágenes y la configuración que no
está en git, guarda 14 días y deja en `/srv/respaldos/mercado/estado` una línea
que dice si la última salió bien. El 11/12/2026 se probó restaurar la copia en
una base temporal: coincidió con la real. Las copias quedan en el mismo
servidor: falta sumar una copia afuera (Backblaze), como tiene CIMBA.

## Primera instalación (ya hecha)

`vps-instalar.sh`, `vps-nginx.sh` y `vps-preparar-plataforma.sh` quedan como
registro de lo que se corrió. Los tres se niegan a correr dos veces.

## Pendiente

- **Dominio definitivo.** Cuando sistemas delegue el subdominio: sumarlo al
  `server_name`, reemitir el certificado con los dos nombres, cambiar
  `NEXT_PUBLIC_APP_URL` y desplegar de nuevo (Next la lee al compilar, y de
  ahí salen los QR). Dentro de la red municipal, Fortinet intercepta las
  direcciones `nip.io` y el navegador muestra un error de certificado.
- **CiDiTuc.** Vecinos y comerciantes no pueden ingresar hasta que DITEC
  registre la aplicación (clave `mercado`, retorno
  `https://<dominio>/auth/cidituc/callback`) y se ponga
  `CIDITUC_INGRESO_HABILITADO="true"`. Se registra el dominio definitivo:
  cambiarlo después exige otro despliegue de ellos.
- **Indexación.** Apagada. Se prende con `PERMITIR_INDEXACION="true"` y un
  despliegue, recién cuando el contenido esté validado.
- **Prueba de reinicio.** El servicio de systemd está habilitado, pero no se
  reinició el servidor para comprobarlo porque lo comparten otros proyectos.
- **Copia de respaldo fuera del servidor.**
