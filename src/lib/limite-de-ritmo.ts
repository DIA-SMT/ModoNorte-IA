/**
 * Límite de ritmo en memoria: como mucho `maximo` usos por clave dentro de una
 * ventana de `ventanaMs`.
 *
 * Es un mecanismo simple, traído de FerIA: vive en la memoria del proceso. En
 * la VPS corre un solo proceso, así que el tope es exacto; si algún día hubiera
 * varios, cada uno llevaría su cuenta y el tope real sería mayor. También se
 * pierde la cuenta en cada reinicio. Alcanza para lo que importa acá, que es
 * que nadie pueda probar contraseñas sin techo (ver `src/actions/auth.ts`).
 */
export function crearLimiteDeRitmo({
  ventanaMs,
  maximo,
}: {
  ventanaMs: number;
  maximo: number;
}): (clave: string, ahora?: number) => boolean {
  const usos = new Map<string, number[]>();

  /** Devuelve `true` si la clave ya llegó al tope; si no, cuenta este uso. */
  return function supera(clave: string, ahora = Date.now()): boolean {
    const recientes = (usos.get(clave) ?? []).filter(
      (momento) => ahora - momento < ventanaMs,
    );

    if (recientes.length >= maximo) {
      usos.set(clave, recientes);
      return true;
    }

    recientes.push(ahora);
    usos.set(clave, recientes);

    // Que el mapa no crezca sin techo con claves que nunca vuelven.
    if (usos.size > 5000) {
      for (const [otra, momentos] of usos) {
        if (momentos.every((momento) => ahora - momento >= ventanaMs)) {
          usos.delete(otra);
        }
      }
    }

    return false;
  };
}

/**
 * De dónde viene la petición, para los topes por origen.
 *
 * Se lee `X-Real-IP`, que nginx **pisa** con la dirección real de quien se
 * conecta (ver scripts/vps-nginx.sh). No se usa `X-Forwarded-For`: nginx le
 * agrega la dirección al final de lo que mande el cliente, así que el primer
 * valor lo escribe quien quiera y serviría para esquivar el tope cambiándolo en
 * cada intento.
 *
 * Sin proxy adelante —en desarrollo— la cabecera no existe y todos comparten
 * una sola cuenta, que es lo correcto para una sola máquina.
 *
 * Recibe las cabeceras en vez de leerlas para servir igual en una Server
 * Action (`headers()`) y en el middleware (`peticion.headers`).
 */
export function origenDeRed(cabeceras: {
  get(nombre: string): string | null;
}): string {
  return cabeceras.get("x-real-ip")?.trim() || "sin-proxy";
}
