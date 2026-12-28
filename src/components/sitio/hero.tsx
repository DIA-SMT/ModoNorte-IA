"use client";

import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";

import { useProgreso } from "@/components/movimiento/progreso";

/**
 * Portada: la esquina del reloj vista desde el aire, que se aleja despacio
 * mientras el título sube. Al bajar, la foto se hunde (parallax) y se apaga.
 */
export function Hero() {
  const ref = useProgreso<HTMLElement>("salida");

  return (
    <section
      ref={ref}
      className="grano relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-tinta-950 text-white"
    >
      <div
        className="absolute inset-0 -z-10"
        style={{
          transform: "translate3d(0, calc(var(--p, 0) * 22%), 0)",
          opacity: "calc(1 - var(--p, 0) * 0.7)",
        }}
      >
        <Image
          src="/mercado/esquina-aerea.webp"
          alt="Vista aérea de la esquina del Mercado del Norte, con su fachada art déco y el reloj restaurado"
          fill
          priority
          quality={90}
          sizes="100vw"
          className="animate-[acercar_28s_ease-out_forwards] object-cover object-[52%_35%]"
        />
        {/* Velo: azul noche abajo y a la izquierda, donde va el texto. */}
        <div className="absolute inset-0 bg-linear-to-t from-tinta-950 via-tinta-950/55 to-tinta-950/25" />
        <div className="absolute inset-0 bg-linear-to-r from-tinta-950/80 via-tinta-950/20 to-transparent" />
        <div className="absolute inset-0 bg-municipal-700/20 mix-blend-multiply" />
      </div>

      <div className="mx-auto w-full max-w-7xl px-5 pt-32 pb-10 sm:px-8 sm:pb-14">
        <p
          className="volanta flex items-center gap-4 text-acento-400 opacity-0"
          style={{ animation: "entrar 1.2s var(--ease-salida) 0.2s forwards" }}
        >
          <span className="h-px w-12 bg-acento-400" />
          Desde 1939 · Vuelve en 2026
        </p>

        <h1 className="titulo mt-6 text-[clamp(3rem,10.5vw,9rem)] leading-[0.95]">
          {["Mercado", "del Norte"].map((linea, i) => (
            <span key={linea} className="block overflow-hidden pb-[0.12em]">
              <span
                className={
                  "block translate-y-[110%] " + (i === 1 ? "italic sm:pl-[0.9em]" : "")
                }
                style={
                  {
                    animation: `subir 1.5s var(--ease-salida) ${0.35 + i * 0.16}s forwards`,
                  } as CSSProperties
                }
              >
                {linea}
              </span>
            </span>
          ))}
        </h1>

        <div
          className="mt-10 border-t border-white/15 pt-8 opacity-0"
          style={{ animation: "entrar 1.4s var(--ease-salida) 1s forwards" }}
        >
          <div className="max-w-xl">
            <p className="text-lg leading-relaxed text-white/75 sm:text-xl">
              El corazón comercial de San Miguel de Tucumán vuelve a latir en la
              esquina de siempre. Con su historia intacta y una vida nueva
              adentro.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="#historia"
                className="group inline-flex items-center gap-3 rounded-full bg-acento-400 px-7 py-3.5 text-sm font-semibold text-tinta-950 transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5 hover:bg-white"
              >
                Recorré su historia
                <span
                  aria-hidden="true"
                  className="transition-transform duration-500 ease-[var(--ease-salida)] group-hover:translate-y-1"
                >
                  ↓
                </span>
              </Link>
              <Link
                href="/locales"
                className="inline-flex items-center rounded-full border border-white/40 px-7 py-3.5 text-sm font-semibold text-white transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5 hover:bg-white hover:text-tinta-950 focus-visible:outline-white"
              >
                Ver los locales
              </Link>
            </div>
          </div>
        </div>

        <p className="mt-10 text-[0.65rem] tracking-wider text-white/35">
          Foto: Prensa — Municipalidad de San Miguel de Tucumán
        </p>
      </div>
    </section>
  );
}
