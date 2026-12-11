"use client";

import { useEffect } from "react";

/**
 * Lleva la página arriba de todo al montarse, y cada vez que cambia `clave`.
 *
 * Hace falta en las pantallas a las que se llega por la redirección de una
 * Server Action: ahí Next no reacomoda el scroll como en una navegación
 * común. El vecino toca «Quiero este cupón» —que está al final de la página
 * del cupón— y, sin esto, la página de su código le aparecía desplazada esa
 * misma distancia: veía el pie del sitio en lugar del QR. Lo mismo el
 * comerciante después de confirmar.
 *
 * `instant` a propósito: el sitio tiene `scroll-behavior: smooth`, y acá no se
 * quiere ver un recorrido sino llegar.
 *
 * Sin JavaScript no hay nada que arreglar: el formulario se envía con una
 * carga de página completa, que arranca arriba.
 */
export function AlTope({ clave }: { clave: string }) {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [clave]);

  return null;
}
