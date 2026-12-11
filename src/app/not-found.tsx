import type { Metadata } from "next";

import { PaginaDeAviso } from "@/components/plataforma/pagina-de-aviso";
import { BotonLink } from "@/components/ui/boton";

export const metadata: Metadata = {
  title: "No encontramos esa página",
  robots: { index: false, follow: false },
};

/**
 * El «no encontrado» de todo el sitio.
 *
 * Es también lo que ve quien pide algo que existe pero no puede ver —el cupón
 * de un comercio sin aprobar, un canje ajeno—: las consultas devuelven `null`
 * para las dos cosas, así probar direcciones no sirve para averiguar qué hay.
 * Por eso el texto no afirma que la página no exista.
 */
export default function NoEncontrado() {
  return (
    <PaginaDeAviso
      volanta="Mercado del Norte"
      titulo="No encontramos esa página"
      acciones={
        <>
          <BotonLink href="/">Ir al inicio</BotonLink>
          <BotonLink href="/beneficios" variante="contorno">
            Ver los beneficios
          </BotonLink>
          <BotonLink href="/locales" variante="contorno">
            Ver los locales
          </BotonLink>
        </>
      }
    >
      <p>
        Puede que la dirección esté mal escrita, que el enlace sea viejo o que
        lo que buscabas ya no esté publicado.
      </p>
    </PaginaDeAviso>
  );
}
