"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";

import { useProgreso } from "@/components/movimiento/progreso";
import { Revelar, TituloRevelado } from "@/components/movimiento/revelar";
import { cn } from "@/lib/cn";
import { HITOS, type Hito } from "@/lib/contenido";

/** Dibujos de línea para las láminas, en un lienzo de 120×120. */
const MOTIVOS: Record<Hito["motivo"], ReactNode> = {
  carreta: (
    <>
      <circle cx="42" cy="82" r="20" />
      <path d="M42 62v40M22 82h40M28 68l28 28M56 68 28 96" />
      <path d="M30 60h62l6-22H24l6 22ZM92 60l16 6" />
    </>
  ),
  arcos: (
    <>
      <path d="M14 100V58a14 14 0 0 1 28 0v42M46 100V58a14 14 0 0 1 28 0v42M78 100V58a14 14 0 0 1 28 0v42" />
      <path d="M8 100h104M8 34h104M14 34V24h92v10" />
    </>
  ),
  almenas: (
    <>
      <path d="M16 100V40h10v-8h10v8h12v-8h10v8h12v-8h10v8h12v-8h10v8h-8v60" />
      <path d="M8 100h104M50 100V74a10 10 0 0 1 20 0v26M30 56v12M90 56v12" />
    </>
  ),
  pico: (
    <>
      <path d="M26 96 78 44M62 30c14-4 30 2 38 16M70 36l12 12" />
      <path d="M14 104h92M22 104l8-14h18l6 14M70 104l6-10h14l6 10" />
    </>
  ),
  reloj: (
    <>
      <path d="M40 104V34h6v-8h6v-8h16v8h6v8h6v70" />
      <circle cx="60" cy="48" r="11" />
      <path d="M60 41v7l5 3M46 72h28M46 86h28M20 104h80M26 104V64h14M94 104V64H80" />
    </>
  ),
  puesto: (
    <>
      <path d="M14 46 22 24h76l8 22M14 46a11.500 11.500 0 0 0 23 0 11.500 11.500 0 0 0 23 0 11.500 11.500 0 0 0 23 0 11.500 11.500 0 0 0 23 0" />
      <path d="M20 56v48h80V56M20 80h80M44 92h32" />
    </>
  ),
  sello: (
    <>
      <circle cx="60" cy="52" r="30" />
      <circle cx="60" cy="52" r="21" />
      <path d="m50 52 7 7 14-14M44 78l-8 28 24-12 24 12-8-28" />
    </>
  ),
  candado: (
    <>
      <rect x="28" y="54" width="64" height="48" rx="6" />
      <path d="M42 54V40a18 18 0 0 1 36 0v14M60 72v12" />
      <circle cx="60" cy="72" r="4" />
    </>
  ),
  andamio: (
    <>
      <path d="M22 106V18M98 106V18M22 34h76M22 62h76M22 90h76M22 34l76 28M98 62 22 90" />
      <path d="M12 106h96" />
    </>
  ),
  sol: (
    <>
      <path d="M12 96h96M28 96a32 32 0 0 1 64 0" />
      <path d="M60 22v26M26 40l18 20M94 40 76 60M10 70l24 8M110 70l-24 8" />
    </>
  ),
};

function Lamina({ hito, indice }: { hito: Hito; indice: number }) {
  const memoria = hito.epoca === "memoria";
  return (
    <div
      className={cn(
        // En escritorio el alto de la foto sale del alto de la pantalla: el
        // álbum queda fijo entre el encabezado y el riel de años, y con un
        // alto fijo las láminas se metían debajo del encabezado en pantallas
        // bajas. Los 38.5rem son lo que ocupa todo lo demás (encabezado, año,
        // título, texto, cita y riel).
        "grano group/lamina relative aspect-[3/2] overflow-hidden rounded-sm lg:aspect-auto lg:h-[clamp(8rem,calc(100vh-38.5rem),16.6rem)]",
        memoria
          ? "bg-papel-200 text-papel-800"
          : "bg-linear-to-br from-municipal-600 to-tinta-900 text-white",
      )}
    >
      {hito.foto ? (
        <>
          {/* Las fotos viejas van en sepia y recuperan su tono al pasar. */}
          <Image
            src={hito.foto}
            alt={hito.pie ?? ""}
            fill
            sizes="(min-width: 1024px) 25rem, 90vw"
            className={cn(
              "object-cover transition-[filter,scale] duration-[1.6s] ease-[var(--ease-salida)] group-hover/lamina:scale-105",
              memoria &&
                "contrast-[0.95] sepia-[0.7] group-hover/lamina:contrast-100 group-hover/lamina:sepia-0",
            )}
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-linear-to-t from-black/65 via-transparent to-black/25"
          />
          {hito.pie && (
            <span className="absolute right-6 bottom-5 left-6 text-[0.68rem] leading-snug font-medium text-white/90">
              {hito.pie}
            </span>
          )}
        </>
      ) : (
        <>
          {/* El año, enorme y apenas marcado, como una marca de agua. */}
          <span
            aria-hidden="true"
            className={cn(
              "titulo absolute -right-3 -bottom-10 text-[10rem] leading-none transition-transform duration-[1.6s] ease-[var(--ease-salida)] select-none group-hover/lamina:-translate-x-3",
              memoria ? "text-papel-300" : "text-white/10",
            )}
          >
            {hito.anio.slice(2)}
          </span>
          {/* Rayos art déco que salen de atrás del dibujo y giran al pasar. */}
          <span
            aria-hidden="true"
            className="absolute top-1/2 left-[30%] size-[130%] -translate-x-1/2 -translate-y-1/2 transition-transform duration-[2.4s] ease-[var(--ease-salida)] group-hover/lamina:rotate-12"
            style={{
              background: memoria
                ? "repeating-conic-gradient(rgb(138 111 71 / 0.13) 0deg 4deg, transparent 4deg 12deg)"
                : "repeating-conic-gradient(rgb(255 255 255 / 0.09) 0deg 4deg, transparent 4deg 12deg)",
              maskImage:
                "radial-gradient(circle, transparent 17%, black 17.5%, transparent 46%)",
            }}
          />
          {/* Medallón: el dibujo dentro de un doble aro, como un sello. */}
          <span
            className={cn(
              "absolute top-1/2 left-[30%] grid aspect-square h-[62%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border transition-transform duration-[1.6s] ease-[var(--ease-salida)] group-hover/lamina:scale-105",
              memoria
                ? "border-papel-600/50 bg-papel-100"
                : "border-white/40 bg-tinta-900/60",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-1.5 rounded-full border border-dashed",
                memoria ? "border-papel-600/35" : "border-white/25",
              )}
            />
            <svg
              viewBox="0 0 120 120"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="relative size-[62%]"
            >
              {MOTIVOS[hito.motivo]}
            </svg>
          </span>
          {/* Viñeta: los bordes un poco más oscuros, como papel gastado. */}
          <span
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background: memoria
                ? "radial-gradient(ellipse at 40% 45%, transparent 45%, rgb(77 61 40 / 0.22) 100%)"
                : "radial-gradient(ellipse at 40% 45%, transparent 45%, rgb(3 14 36 / 0.45) 100%)",
            }}
          />
          {/* Esquineros del marco. */}
          {(
            [
              "top-3 left-3 border-t-2 border-l-2",
              "top-3 right-3 border-t-2 border-r-2",
              "bottom-3 left-3 border-b-2 border-l-2",
              "right-3 bottom-3 border-r-2 border-b-2",
            ] as const
          ).map((esquina) => (
            <span
              key={esquina}
              aria-hidden="true"
              className={cn(
                "absolute size-4",
                esquina,
                memoria ? "border-papel-600/70" : "border-acento-400/80",
              )}
            />
          ))}
        </>
      )}
      {/* Marco fino por dentro, de álbum. */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-3 border",
          hito.foto
            ? "border-white/35"
            : memoria
              ? "border-papel-600/30"
              : "border-white/20",
        )}
      />
      <span
        className={cn(
          "absolute top-6 right-7 text-[0.6rem] font-semibold tracking-[0.3em] uppercase",
          hito.foto
            ? "text-white/85"
            : memoria
              ? "text-papel-600"
              : "text-white/60",
        )}
      >
        Lámina {String(indice + 1).padStart(2, "0")}
      </span>
    </div>
  );
}

function Tarjeta({ hito, indice }: { hito: Hito; indice: number }) {
  const memoria = hito.epoca === "memoria";
  return (
    <article className="flex w-full shrink-0 flex-col lg:w-[25rem]">
      <div
        className={cn(
          "p-3 pb-0 shadow-[0_30px_60px_-30px_rgb(77_61_40/0.55)] transition-transform duration-700 ease-[var(--ease-salida)] hover:rotate-0",
          memoria ? "bg-papel-50" : "bg-white",
          indice % 2 ? "lg:rotate-[0.8deg]" : "lg:-rotate-[0.8deg]",
        )}
      >
        <Lamina hito={hito} indice={indice} />
        <p className="flex items-baseline gap-3 px-2 pt-4 pb-4">
          {hito.prefijo && (
            <span className="text-[0.65rem] font-semibold tracking-[0.22em] text-slate-500 uppercase">
              {hito.prefijo}
            </span>
          )}
          <span
            className={cn(
              "titulo text-5xl tabular-nums",
              memoria ? "text-papel-800" : "text-municipal-600",
            )}
          >
            {hito.anio}
          </span>
        </p>
      </div>
      <h3 className="titulo mt-7 text-3xl text-tinta-900">{hito.titulo}</h3>
      <p className="mt-4 leading-relaxed text-slate-600">{hito.texto}</p>
      {hito.cita && (
        <figure className="mt-6 border-l-2 border-acento-400 pl-5">
          <blockquote className="titulo text-xl leading-snug text-tinta-800 italic">
            «{hito.cita.texto}»
          </blockquote>
          <figcaption className="mt-2 text-xs tracking-wide text-slate-500">
            {hito.cita.autor}
          </figcaption>
        </figure>
      )}
    </article>
  );
}

/**
 * La línea de tiempo. En escritorio la sección queda fija y el scroll vertical
 * mueve el álbum de costado; el fondo pasa del sepia al papel claro a medida
 * que se llega al presente. En celular es una columna con su riel a la
 * izquierda.
 */
export function LineaDeTiempo() {
  const [actual, setActual] = useState(0);
  const ref = useProgreso<HTMLDivElement>("fijado", (p) => {
    setActual(Math.min(HITOS.length - 1, Math.round(p * (HITOS.length - 1))));
  });

  return (
    <section id="historia" className="relative bg-papel-100">
      {/* Encabezado */}
      <div className="mx-auto max-w-7xl px-5 pt-28 pb-16 sm:px-8 sm:pt-36">
        <Revelar>
          <p className="volanta text-papel-600">Álbum de familia</p>
        </Revelar>
        <TituloRevelado
          texto="Más de ciento cincuenta años en la misma esquina"
          enfasis={["misma", "esquina"]}
          className="titulo mt-5 max-w-4xl text-5xl text-tinta-900 sm:text-6xl lg:text-7xl"
        />
        <Revelar demora={250}>
          <p className="mt-7 max-w-xl text-lg leading-relaxed text-slate-600">
            Antes de ser edificio fue parada de carretas. Después fue castillo,
            frigorífico modelo, barra de pizzería y memoria de todos. Esta es
            su historia, lámina por lámina.
          </p>
        </Revelar>
      </div>

      {/* Escritorio: álbum horizontal fijado */}
      <div
        ref={ref}
        className="relative hidden lg:block"
        style={{ height: `${HITOS.length * 62}vh` }}
      >
        <div
          className="sticky top-0 flex h-screen flex-col justify-center overflow-hidden pt-[5.5rem] pb-24"
          style={{
            background:
              "color-mix(in oklab, var(--color-papel-50) calc(var(--p, 0) * 100%), var(--color-papel-200))",
          }}
        >
          <div
            className="flex w-max items-start gap-20 pr-[30vw] pl-[max(2rem,calc((100vw-80rem)/2+2rem))] will-change-transform"
            style={{
              transform:
                "translate3d(calc(var(--p, 0) * (100vw - 100%)), 0, 0)",
            }}
          >
            {HITOS.map((hito, i) => (
              <Tarjeta key={hito.anio} hito={hito} indice={i} />
            ))}
          </div>

          {/* Riel de años */}
          <div className="absolute inset-x-0 bottom-8 mx-auto flex max-w-7xl items-center gap-6 px-8">
            <span className="titulo w-20 text-3xl text-tinta-900 tabular-nums">
              {HITOS[actual]?.anio}
            </span>
            <div className="relative h-px flex-1 bg-tinta-900/15">
              <span
                className="absolute inset-0 origin-left bg-tinta-900"
                style={{ transform: "scaleX(var(--p, 0))" }}
              />
              {HITOS.map((h, i) => (
                <span
                  key={h.anio}
                  className={cn(
                    "absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-500",
                    i <= actual ? "scale-100 bg-tinta-900" : "scale-75 bg-papel-300",
                    i === actual && "scale-[1.8] bg-acento-400 ring-2 ring-tinta-900",
                  )}
                  style={{ left: `${(i / (HITOS.length - 1)) * 100}%` }}
                />
              ))}
            </div>
            <span className="w-20 text-right text-xs tracking-[0.2em] text-slate-500 uppercase">
              {String(actual + 1).padStart(2, "0")} / {HITOS.length}
            </span>
          </div>
        </div>
      </div>

      {/* Celular: columna */}
      <ol className="relative mx-auto max-w-xl space-y-20 px-5 pb-28 sm:px-8 lg:hidden">
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-5 w-px bg-papel-300 sm:left-8"
        />
        {HITOS.map((hito, i) => (
          <Revelar como="li" key={hito.anio} className="relative pl-7">
            <span
              aria-hidden="true"
              className="absolute top-2 left-0 size-2.5 -translate-x-1/2 rounded-full bg-acento-400 ring-4 ring-papel-100"
            />
            <Tarjeta hito={hito} indice={i} />
          </Revelar>
        ))}
      </ol>
    </section>
  );
}
