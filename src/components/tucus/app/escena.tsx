import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/cn";

/*
  La escena de las dos apps: la luz de atrás y la foto completa de arriba. Los
  estilos y el porqué de cada capa están en `src/app/apps.css`.
*/

/** La esquina del Mercado de noche: la foto de las dos apps. */
export const FOTO_DEL_MERCADO = "/mercado/esquina-noche.webp";

/**
 * La luz de atrás. Cada marco pone una; la pantalla de un local suma la suya
 * con `color` y queda encima.
 */
export function LuzAmbiental({ color }: { color?: string }) {
  return (
    <div
      aria-hidden="true"
      className="luz-ambiental print:hidden"
      style={color ? ({ "--luz-a": color, "--luz-b": color } as CSSProperties) : undefined}
    />
  );
}

/**
 * Una foto que llena a su contenedor, con el velo donde se apoya el texto.
 *
 * La foto la sube cada local, y puede ser clarísima: los porcentajes salen de
 * pedir 4,5:1 para texto blanco sobre una foto blanca. Entre el encabezado y
 * el vidrio el velo se abre, y ahí no va texto suelto. Con `parejo` no se
 * abre: para las pantallas con texto en todo el alto.
 */
export function FotoDeFondo({
  foto,
  color,
  parejo = false,
}: {
  foto: string | null;
  color: string;
  parejo?: boolean;
}) {
  const velo = parejo
    ? `linear-gradient(180deg, rgb(5 18 48 / 0.7) 0, color-mix(in srgb, ${color} 74%, transparent) 60%, ${color} 100%)`
    : `linear-gradient(180deg, rgb(5 18 48 / 0.66) 0, rgb(5 18 48 / 0.62) 15%, rgb(5 18 48 / 0.16) 32%, color-mix(in srgb, ${color} 62%, transparent) 64%, ${color} 100%)`;
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10">
      {foto && (
        <Image
          src={foto}
          alt=""
          fill
          priority
          sizes="(min-width: 64rem) 72rem, 28rem"
          className={cn("object-cover", foto === FOTO_DEL_MERCADO && "object-[50%_18%] lg:object-[50%_10%]")}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background: foto
            ? velo
            : "radial-gradient(90% 70% at 90% 0%, rgb(255 255 255 / 0.28), transparent 70%), linear-gradient(180deg, transparent 40%, rgb(5 18 48 / 0.28))",
        }}
      />
    </div>
  );
}

/**
 * El bloque de arriba: la foto de borde a borde, también debajo de la barra de
 * estado del celular, con un velo que la oscurece donde va el texto. Termina
 * en las curvas celeste y amarilla. En la computadora es una tarjeta.
 *
 * Sin foto queda el color, con la misma luz.
 */
export function Portada({
  foto,
  color = "#0D3F94",
  className,
  children,
}: {
  foto: string | null;
  /** El color en que se apoya el texto, al pie de la foto. */
  color?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative isolate text-white", className)}>
      <div
        aria-hidden="true"
        style={{ backgroundColor: color }}
        className="recorte-curvo absolute inset-0 -z-10 overflow-hidden lg:rounded-[32px]"
      >
        <FotoDeFondo foto={foto} color={color} />
        <svg viewBox="0 0 400 48" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-10 w-full">
          <path d="M0 22C90 2 190 4 270 16s100 14 130 4v28H0z" fill="#2EB1FF" />
          <path d="M0 30C100 12 200 14 280 26s90 12 120 4v18H0z" fill="#F5D90A" />
        </svg>
      </div>
      {children}
    </div>
  );
}
