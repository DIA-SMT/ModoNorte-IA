/*
  Qué hacer con lo que lee la cámara de la app de Tucus. Sólo sirve una
  dirección de caja (`…/mis-tucus/caja/<código>`): de ella se toma el código y
  se va a esa caja en este mismo sitio, venga de donde venga el QR.
*/

const RUTA_DE_CAJA = /\/mis-tucus\/caja\/([A-Za-z0-9_-]{8,64})\/?$/;

/** El código de caja de lo que se leyó, o `null` si no es un QR de caja de Tucus. */
export function codigoDeCaja(leido: string): string | null {
  try {
    const url = new URL(leido.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return RUTA_DE_CAJA.exec(url.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}
