import type { ReactNode } from "react";

import { Revelar, TituloRevelado } from "@/components/movimiento/revelar";
import {
  BarraDeSecciones,
  type Seccion,
} from "@/components/plataforma/barra-secciones";
import { Encabezado } from "@/components/sitio/encabezado";
import { Pie } from "@/components/sitio/pie";
import { cn } from "@/lib/cn";

/**
 * Qué cartel lleva la página, si lleva alguno.
 *
 *  · `prototipo` → la página entera es una maqueta: nada de lo que muestra sale
 *                  de la base. Hoy no queda ninguna así; es el valor por
 *                  defecto para que una página nueva no se pase por real.
 *  · `ejemplos`  → la página es de verdad, pero entre lo que muestra hay
 *                  comercios cargados por el seed (`Comercio.esEjemplo`).
 *  · `numeros-de-ejemplo` → lo mismo para `/datos`, que no muestra locales
 *                  sino cuentas: los números son de verdad —salen de la base—
 *                  pero lo que cuentan son comercios de demostración.
 *  · `ninguno`   → todo lo que se ve es real.
 *
 * El cartel no es decorativo: un sitio firmado por la Municipalidad no puede
 * dejar que un comercio inventado se lea como uno que existe.
 */
export type Aviso =
  "prototipo" | "ejemplos" | "numeros-de-ejemplo" | "ninguno";

/** El cartel, o nada. Lo usan también las páginas de detalle. */
export function AvisoDePlataforma({ aviso }: { aviso: Aviso }) {
  if (aviso === "ninguno") return null;

  return (
    <p className="inline-flex items-center gap-3 rounded-full border border-acento-500 bg-acento-100 px-5 py-2.5 text-sm text-tinta-900">
      <span
        aria-hidden="true"
        className="size-2 shrink-0 animate-pulse rounded-full bg-acento-700"
      />
      {aviso === "prototipo" ? (
        <span>
          <strong className="font-semibold">Prototipo.</strong> Los locales,
          promociones y números de esta página son de ejemplo. MODO NORTE+ es
          una propuesta en desarrollo.
        </span>
      ) : aviso === "numeros-de-ejemplo" ? (
        <span>
          <strong className="font-semibold">Datos de ejemplo.</strong> Estos
          números salen de comercios de demostración: todavía no hay comercios
          reales adheridos.
        </span>
      ) : (
        <span>
          <strong className="font-semibold">Datos de ejemplo.</strong> Los
          locales y promociones que ves son de ejemplo: no son comercios ni
          ofertas reales.
        </span>
      )}
    </p>
  );
}

interface PropsCascaron {
  /** La sección de MODO NORTE+ que se marca como actual en la barra, o
   *  `null` si la página no es de ninguna (el panel municipal). */
  seccion: Seccion | null;
  /**
   * Al imprimir, la página sale sin encabezado, barra ni pie: sólo el
   * contenido, sobre blanco. Lo pide el panel municipal, que tiene un cartel
   * para imprimir y listados que se llevan en papel a una reunión.
   */
  soloContenidoAlImprimir?: boolean;
  /**
   * El encabezado, la barra y el pie, sólo desde 1024 px. Más angosto, la
   * página trae su propio marco de app: lo pide el mostrador del comerciante,
   * que en el celular se usa de pie, con un cliente enfrente.
   */
  marcoSoloEnEscritorio?: boolean;
  /**
   * El estado de sesión, para la derecha de la barra: un `<SesionEnBarra>`.
   *
   * Llega armado desde la página y no se lee acá a propósito. Leer la sesión
   * es leer una cookie, y eso vuelve dinámica a la página que lo haga; si lo
   * hiciera el marco, `/negocios` y `/datos` dejarían de ser estáticas sólo
   * por mostrar un botón. Lo pasan las páginas que ya son dinámicas.
   */
  sesion?: ReactNode;
  children: ReactNode;
}

/**
 * Lo que comparten todas las páginas de la plataforma: el encabezado del sitio,
 * la barra de secciones de MODO NORTE+ y el pie. Las páginas de detalle lo usan
 * directo; las de portada, a través de `MarcoPlataforma`.
 */
export function CascaronPlataforma({
  seccion,
  sesion,
  soloContenidoAlImprimir = false,
  marcoSoloEnEscritorio = false,
  children,
}: PropsCascaron) {
  // Los envoltorios no cambian nada en pantalla: `contents` los saca de la
  // caja, y sólo al imprimir pasan a `hidden`. Así no hace falta tocar el
  // encabezado ni el pie, que son del sitio.
  const fuera = cn(
    marcoSoloEnEscritorio ? "hidden lg:contents" : "contents",
    soloContenidoAlImprimir && "print:hidden",
  );

  return (
    <>
      <div className={fuera}>
        <Encabezado solido />
      </div>
      {/* El encabezado es fijo y flota encima: este relleno es su alto. */}
      <main
        className={cn(
          marcoSoloEnEscritorio ? "lg:bg-papel-50 lg:pt-[4.5rem]" : "bg-papel-50 pt-16 sm:pt-[4.5rem]",
          soloContenidoAlImprimir && "print:bg-white print:pt-0",
        )}
      >
        <div className={fuera}>
          <BarraDeSecciones actual={seccion} sesion={sesion} />
        </div>
        {children}
      </main>
      <div className={fuera}>
        <Pie />
      </div>
    </>
  );
}

interface Props extends PropsCascaron {
  volanta: string;
  titulo: string;
  enfasis?: string[];
  bajada: string;
  /** Por defecto `prototipo`: una página nueva es maqueta hasta que se diga
   *  lo contrario, y es mejor un cartel de más que uno de menos. */
  aviso?: Aviso;
}

/**
 * Marco de las páginas de portada de la plataforma: la barra de secciones, la
 * portada de papel con el título y, si corresponde, el aviso.
 */
export function MarcoPlataforma({
  volanta,
  titulo,
  enfasis,
  bajada,
  seccion,
  sesion,
  aviso = "prototipo",
  children,
}: Props) {
  return (
    <CascaronPlataforma seccion={seccion} sesion={sesion}>
      <div className="mx-auto max-w-7xl px-5 pt-14 pb-14 sm:px-8 sm:pt-20">
        <Revelar>
          <p className="volanta text-municipal-600">{volanta}</p>
        </Revelar>
        <TituloRevelado
          como="h1"
          texto={titulo}
          enfasis={enfasis}
          className="titulo mt-5 max-w-4xl text-5xl text-tinta-900 sm:text-6xl lg:text-7xl"
        />
        <Revelar demora={200}>
          <p className="mt-7 max-w-2xl text-lg leading-relaxed text-slate-600">
            {bajada}
          </p>
        </Revelar>
        {aviso !== "ninguno" && (
          <Revelar demora={320} className="mt-8">
            <AvisoDePlataforma aviso={aviso} />
          </Revelar>
        )}
      </div>
      <div className="mx-auto max-w-7xl px-5 pb-28 sm:px-8">{children}</div>
    </CascaronPlataforma>
  );
}
