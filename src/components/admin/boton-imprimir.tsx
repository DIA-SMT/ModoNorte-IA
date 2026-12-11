"use client";

import { Boton } from "@/components/ui/boton";

/**
 * Abre el diálogo de impresión del navegador.
 *
 * Es lo único de la página del cartel que necesita JavaScript. Sin él, el
 * cartel se imprime igual con Ctrl+P: las reglas de impresión están en el CSS.
 */
export function BotonImprimir() {
  return (
    <Boton type="button" onClick={() => window.print()}>
      Imprimir el cartel
    </Boton>
  );
}
