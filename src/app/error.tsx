"use client";

import { useEffect } from "react";

import { PaginaDeAviso } from "@/components/plataforma/pagina-de-aviso";
import { Boton, BotonLink } from "@/components/ui/boton";

interface Props {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Lo que se ve cuando una página falla al armarse: típicamente, la base de
 * datos no respondió.
 *
 * **No muestra el error.** El mensaje de una falla de Prisma trae el nombre
 * del servidor, de la base y a veces la consulta entera; en producción Next ya
 * lo reemplaza por uno genérico antes de mandarlo al navegador, y acá tampoco
 * se lo dibuja en desarrollo: una pantalla de error no es donde se depura. El
 * detalle queda en el log del servidor.
 *
 * Lo único que sí se muestra es el `digest`: un número que Next le pone al
 * error y que no dice nada por sí solo, pero permite encontrarlo en el log si
 * alguien llama para avisar.
 */
export default function ErrorDePagina({ error, reset }: Props) {
  useEffect(() => {
    // En la consola del navegador de quien lo vio, para quien dé soporte.
    console.error("[sitio] falló una página:", error.digest ?? "sin código");
  }, [error]);

  return (
    <PaginaDeAviso
      volanta="Mercado del Norte"
      titulo="No pudimos cargar esta página"
      acciones={
        <>
          <Boton type="button" onClick={reset}>
            Probar de nuevo
          </Boton>
          <BotonLink href="/" variante="contorno">
            Ir al inicio
          </BotonLink>
        </>
      }
    >
      <p>
        Tuvimos un problema de nuestro lado y no es algo que hayas hecho vos.
        Suele resolverse solo: esperá un momento y volvé a probar.
      </p>
      {error.digest && (
        <p className="text-sm text-slate-500">
          Si sigue pasando y querés avisarnos, este código nos ayuda a
          encontrarlo: <span className="font-medium">{error.digest}</span>
        </p>
      )}
    </PaginaDeAviso>
  );
}
