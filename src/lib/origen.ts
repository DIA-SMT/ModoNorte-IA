/**
 * La dirección pública del sitio, para armar un enlace absoluto.
 *
 * Hace falta en un solo lugar: el QR de un canje lleva una URL completa, porque
 * la lee la cámara de otro teléfono y ahí no hay «la página donde estoy» contra
 * la cual resolver una ruta relativa.
 *
 * Se prefiere `NEXT_PUBLIC_APP_URL`. Las cabeceras de la petición son el
 * respaldo y no la fuente: detrás de nginx la URL que ve Next es
 * `http://localhost:<puerto>` (ver src/lib/redireccion.ts), y `Host` y
 * `X-Forwarded-Host` los escribe quien manda la petición. Con la variable
 * definida, un `Host` inventado no consigue que el QR de nadie apunte a otro
 * sitio.
 *
 * Una excepción: si la variable quedó con el valor de desarrollo
 * (`http://localhost:…`) y la petición llega por un dominio de verdad, vale
 * el dominio. Un QR que apunta a `localhost` no falla con ningún error: el
 * comerciante lo escanea y su teléfono no abre nada. Es preferible creerle a
 * nginx que imprimir códigos que no sirven.
 *
 * Es lógica pura: recibe la variable y las cabeceras, no las lee.
 */

/** Un host con puerto opcional, y nada más: sin usuario, ruta ni espacios. */
const FORMA_DE_HOST = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?$/i;

/** Sólo el origen de una URL http(s) bien formada, o `null`. */
function origenDe(url: string | undefined | null): string | null {
  if (!url) return null;

  try {
    const { protocol, origin } = new URL(url.trim());
    return protocol === "https:" || protocol === "http:" ? origin : null;
  } catch {
    return null;
  }
}

const ES_LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/** Una cabecera puede traer varios valores separados por coma: vale el primero. */
function primerValor(cabecera: string | null): string {
  return cabecera?.split(",")[0]?.trim() ?? "";
}

export function origenPublico(
  variable: string | undefined,
  cabeceras: { get(nombre: string): string | null },
): string | null {
  const configurado = origenDe(variable);

  const host =
    primerValor(cabeceras.get("x-forwarded-host")) ||
    primerValor(cabeceras.get("host"));
  const hostValido = FORMA_DE_HOST.test(host);
  const esLocal = ES_LOCAL.test(host);

  if (configurado) {
    const quedoEnDesarrollo = ES_LOCAL.test(new URL(configurado).host);
    if (!quedoEnDesarrollo || !hostValido || esLocal) return configurado;
  }
  if (!hostValido) return null;

  const declarado = primerValor(cabeceras.get("x-forwarded-proto"));
  const protocolo =
    declarado === "https" || declarado === "http"
      ? declarado
      : esLocal
        ? "http"
        : "https";

  return `${protocolo}://${host}`;
}
