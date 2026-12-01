"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";

import { useProgreso } from "@/components/movimiento/progreso";
import { REINAUGURACION } from "@/lib/contenido";

const META = new Date(REINAUGURACION).getTime();

function falta(ahora: number) {
  const ms = Math.max(0, META - ahora);
  return {
    dias: Math.floor(ms / 86_400_000),
    horas: Math.floor(ms / 3_600_000) % 24,
    minutos: Math.floor(ms / 60_000) % 60,
    segundos: Math.floor(ms / 1000) % 60,
    llego: ms === 0,
  };
}

/** Cuenta regresiva a la reinauguración. */
function CuentaRegresiva() {
  // `null` hasta montar: el servidor no sabe qué hora es en el navegador.
  const [t, setT] = useState<ReturnType<typeof falta> | null>(null);

  useEffect(() => {
    setT(falta(Date.now()));
    const reloj = setInterval(() => setT(falta(Date.now())), 1000);
    return () => clearInterval(reloj);
  }, []);

  if (t?.llego) {
    return (
      <p className="titulo text-3xl text-acento-400 italic">
        Ya abrimos. Te esperamos.
      </p>
    );
  }

  const partes = [
    ["días", t?.dias],
    ["horas", t?.horas],
    ["min", t?.minutos],
    ["seg", t?.segundos],
  ] as const;

  return (
    <dl
      aria-label="Tiempo que falta para la reinauguración"
      className="flex items-start gap-5 sm:gap-8"
    >
      {partes.map(([rotulo, valor], i) => (
        <div key={rotulo} className="flex items-start gap-5 sm:gap-8">
          {i > 0 && (
            <span aria-hidden="true" className="titulo text-3xl text-white/25 sm:text-5xl">
              :
            </span>
          )}
          <div className="text-center">
            <dd className="titulo text-4xl text-white tabular-nums sm:text-6xl">
              {valor === undefined ? "––" : String(valor).padStart(2, "0")}
            </dd>
            <dt className="mt-2 text-[0.62rem] font-medium tracking-[0.25em] text-white/50 uppercase">
              {rotulo}
            </dt>
          </div>
        </div>
      ))}
    </dl>
  );
}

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
          className="mt-10 grid gap-10 border-t border-white/15 pt-8 opacity-0 lg:grid-cols-[1fr_auto] lg:items-end"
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
                href="#reinauguracion"
                className="inline-flex items-center rounded-full border border-white/30 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors duration-500 hover:border-white hover:bg-white/10"
              >
                La reinauguración
              </Link>
            </div>
          </div>

          <div>
            <p className="mb-4 text-xs font-medium tracking-[0.2em] text-white/55 uppercase">
              Jueves 10 de diciembre · 19 h
            </p>
            <CuentaRegresiva />
          </div>
        </div>

        <p className="mt-10 text-[0.65rem] tracking-wider text-white/35">
          Foto: Prensa — Municipalidad de San Miguel de Tucumán
        </p>
      </div>
    </section>
  );
}
