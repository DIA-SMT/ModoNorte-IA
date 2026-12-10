import Image from "next/image";
import type { Rubro } from "@prisma/client";

import { cn } from "@/lib/cn";
import { urlPublica } from "@/lib/media";

/**
 * Una imagen subida por un comercio, llenando a su contenedor.
 *
 * En la base va la ruta del archivo; la URL la arma `urlPublica`. Lo normal es
 * que sea una ruta de este sitio (`/archivos/…`), que es lo que `next/image`
 * sabe optimizar (ver `localPatterns` en next.config.ts). Si alguna vez los
 * archivos se sirven desde otro dominio (`NEXT_PUBLIC_ARCHIVOS_URL`), la imagen
 * va sin optimizar en vez de romper la página por un dominio no declarado.
 *
 * El contenedor tiene que ser `relative` y tener tamaño. Devuelve `null` si no
 * hay imagen, así quien llama decide qué poner en su lugar.
 */
export function ImagenSubida({
  ruta,
  alt,
  sizes,
  prioridad = false,
  className,
}: {
  ruta: string | null;
  alt: string;
  /** Cuánto ocupa en pantalla, para que el navegador pida el tamaño justo. */
  sizes: string;
  prioridad?: boolean;
  className?: string;
}) {
  const url = urlPublica(ruta);
  if (!url) return null;

  return (
    <Image
      src={url}
      alt={alt}
      fill
      sizes={sizes}
      priority={prioridad}
      unoptimized={!url.startsWith("/")}
      className={cn("object-cover", className)}
    />
  );
}

/**
 * El color del medallón de cada rubro, para los locales sin logo.
 *
 * Sale del rubro y no del nombre para que sea estable y diga algo: todas las
 * fiambrerías comparten tono. Son los mismos pares de fondo y texto que ya usa
 * el sitio, todos con contraste AA; el color acompaña y no informa, porque el
 * rubro además está escrito en la tarjeta.
 */
const COLOR_POR_RUBRO: Record<Rubro, string> = {
  GASTRONOMIA: "bg-acento-400 text-tinta-950",
  ALMACEN_Y_FIAMBRERIA: "bg-emerald-100 text-emerald-900",
  INDUMENTARIA: "bg-celeste-200 text-celeste-950",
  HOGAR: "bg-municipal-500 text-white",
  SERVICIOS: "bg-papel-200 text-papel-800",
  OTROS: "bg-tinta-900 text-white",
};

const TAMANIOS = {
  md: { caja: "size-14 text-2xl", sizes: "56px" },
  lg: { caja: "size-24 text-4xl sm:size-28 sm:text-5xl", sizes: "112px" },
} as const;

/** La primera letra o número del nombre. `Array.from` y no `nombre[0]`: así
 *  un nombre que empieza con un emoji no queda partido al medio. */
function inicialDe(nombre: string): string {
  const primera = Array.from(nombre.trim())[0];
  return primera ? primera.toLocaleUpperCase("es-AR") : "·";
}

/**
 * La cara de un local: su logo o, si no subió uno, la inicial del nombre sobre
 * el color de su rubro.
 *
 * Es decorativo —el nombre va escrito al lado—, así que no se le lee nada a
 * quien usa un lector de pantalla.
 */
export function Medallon({
  nombre,
  rubro,
  logo,
  tamanio = "md",
  className,
}: {
  nombre: string;
  rubro: Rubro;
  logo: string | null;
  tamanio?: keyof typeof TAMANIOS;
  className?: string;
}) {
  const medida = TAMANIOS[tamanio];
  const conLogo = urlPublica(logo) !== null;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "titulo relative grid shrink-0 place-items-center overflow-hidden rounded-full",
        medida.caja,
        // Con logo el fondo es blanco: la mayoría viene con fondo transparente.
        conLogo ? "bg-white ring-1 ring-tinta-900/10" : COLOR_POR_RUBRO[rubro],
        className,
      )}
    >
      {conLogo ? (
        <ImagenSubida ruta={logo} alt="" sizes={medida.sizes} />
      ) : (
        inicialDe(nombre)
      )}
    </span>
  );
}
