"use client";

import { useEffect } from "react";

/**
 * Si de esta página se sale enviando un formulario, la siguiente arranca
 * arriba.
 *
 * Es el mismo problema de `AlTope`, visto desde el otro lado: el ingreso
 * redirige a muchas pantallas distintas, y con el teclado o en el celular el
 * formulario queda más abajo que el título. Sin esto, quien entraba a la
 * administración veía el pie del sitio. Va acá y no en cada destino.
 *
 * Sólo cuando hubo un envío: al volver con el botón de atrás, el navegador
 * tiene que poder devolver a la persona a donde estaba.
 */
export function AlTopeAlSalir() {
  useEffect(() => {
    let envio = false;
    const anotar = () => {
      envio = true;
    };
    document.addEventListener("submit", anotar, true);
    return () => {
      document.removeEventListener("submit", anotar, true);
      if (envio) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    };
  }, []);

  return null;
}
