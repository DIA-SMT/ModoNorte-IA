/**
 * Que el pedido salga de una página de este mismo sitio (estándar DIA,
 * 05-migue §1). Sin esto, cualquier página de internet podría usar a Migue
 * como chat gratis con el presupuesto de la Municipalidad.
 *
 * - `Sec-Fetch-Site` lo pone el navegador y la página no lo puede cambiar:
 *   si dice otra cosa que `same-origin`, no.
 * - Sin esa cabecera (navegadores viejos), el `Origin` tiene que ser el mismo
 *   host por el que llegó el pedido (el de nginx, `X-Forwarded-Host`, o `Host`).
 * - Sin ninguna de las dos, no: un `fetch` desde una página siempre manda una.
 *
 * Pura: recibe las cabeceras.
 */
export function envioDelMismoSitio(cabeceras: { get(nombre: string): string | null }): boolean {
  const sitio = cabeceras.get("sec-fetch-site");
  if (sitio) return sitio === "same-origin";
  const origen = cabeceras.get("origin");
  if (!origen) return false;
  let hostDelOrigen: string;
  try {
    hostDelOrigen = new URL(origen).host.toLowerCase();
  } catch {
    return false;
  }
  const host = ((cabeceras.get("x-forwarded-host") ?? cabeceras.get("host") ?? "").split(",")[0] ?? "").trim().toLowerCase();
  return host !== "" && host === hostDelOrigen;
}
