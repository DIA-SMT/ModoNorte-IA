# Despliegue en la VPS

Producción corre en la VPS de la oficina desde el 9/12/2026, con la convención
de la guía «Migrar proyectos a la VPS».

| Qué | Valor |
|---|---|
| Dirección | https://mercado.195-35-42-168.nip.io (provisoria) |
| Usuario y carpeta | `mercado`, `/srv/mercado` |
| Puerto | 3027, sólo en `127.0.0.1` |
| Proceso | pm2 `mercado`, levantado por el servicio `pm2-mercado` de systemd |
| Sitio de nginx | `/etc/nginx/sites-available/mercado` |
| Certificado | Let's Encrypt, se renueva solo con certbot |
| Variables | `/srv/mercado/compartido/.env`: `NODE_ENV` y `NEXT_PUBLIC_APP_URL` |

No hay base de datos ni secretos, así que no hay respaldo diario que armar.

## Desplegar una versión nueva

Con los cambios ya subidos a `main`, desde la máquina que tiene el acceso SSH:

```bash
scp scripts/vps-desplegar.sh feria-vps:/tmp/
ssh feria-vps 'cd / && bash /tmp/vps-desplegar.sh <sha-de-main>'
```

El script clona, construye en una carpeta nueva, pasa el enlace `actual` y
recarga pm2. Si la versión nueva no responde vuelve sola a la anterior, y al
terminar imprime el comando para volver atrás a mano. Deja las tres últimas
versiones en disco.

Después hay que mirar el sitio desde afuera: que la portada y su hoja de
estilos den 200 no alcanza, hay que abrirlo.

## Primera instalación (ya hecha)

`scripts/vps-instalar.sh` y `scripts/vps-nginx.sh` quedan como registro de lo
que se corrió. Los dos se niegan a correr si el usuario, la carpeta o el sitio
ya existen.

## Pendiente

- **Dominio definitivo.** Cuando sistemas delegue el subdominio, se agrega al
  `server_name`, se reemite el certificado con los dos nombres y se cambia
  `NEXT_PUBLIC_APP_URL` (hay que volver a construir: Next la lee al compilar).
- **Indexación.** Está apagada. Se prende con `PERMITIR_INDEXACION="true"` en el
  `.env` y un despliegue nuevo, recién cuando el contenido esté validado.
- **Prueba de reinicio.** El servicio de systemd está habilitado, pero no se
  reinició el servidor para comprobarlo porque lo comparten otros proyectos.
- **El puerto 3027** no figura en la tabla de la guía, que quedó desactualizada.
