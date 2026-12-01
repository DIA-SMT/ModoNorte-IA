"use client";

import { useEffect, useState } from "react";

import { Revelar, TituloRevelado } from "@/components/movimiento/revelar";

/**
 * El reloj de la esquina, dibujado, marcando la hora de verdad de Tucumán.
 */
function RelojDeLaEsquina() {
  const [hora, setHora] = useState<{ h: number; m: number; s: number } | null>(
    null,
  );

  useEffect(() => {
    const leer = () => {
      // Hora de Tucumán (UTC−3, sin horario de verano), esté donde esté quien mira.
      const t = new Date(Date.now() - 3 * 3_600_000);
      setHora({
        h: t.getUTCHours(),
        m: t.getUTCMinutes(),
        s: t.getUTCSeconds(),
      });
    };
    leer();
    const reloj = setInterval(leer, 1000);
    return () => clearInterval(reloj);
  }, []);

  // Las 19:00 de la reinauguración, hasta que el navegador diga la hora.
  const { h, m, s } = hora ?? { h: 19, m: 0, s: 0 };
  const giro = (grados: number) => ({
    transform: `rotate(${grados}deg)`,
    transformOrigin: "100px 100px",
  });

  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label="Reloj con la hora actual de San Miguel de Tucumán"
      className="size-full"
    >
      <circle cx="100" cy="100" r="96" className="fill-papel-50" />
      <circle
        cx="100"
        cy="100"
        r="96"
        fill="none"
        className="stroke-tinta-900"
        strokeWidth="3"
      />
      <circle
        cx="100"
        cy="100"
        r="86"
        fill="none"
        className="stroke-tinta-900/20"
        strokeWidth="0.8"
      />
      {Array.from({ length: 60 }, (_, i) => (
        <line
          key={i}
          x1="100"
          y1={i % 5 === 0 ? 20 : 24}
          x2="100"
          y2={i % 15 === 0 ? 36 : i % 5 === 0 ? 31 : 27}
          className={i % 5 === 0 ? "stroke-tinta-900" : "stroke-tinta-900/35"}
          strokeWidth={i % 15 === 0 ? 4 : i % 5 === 0 ? 2.2 : 0.8}
          transform={`rotate(${i * 6} 100 100)`}
        />
      ))}
      <g strokeLinecap="round" className="stroke-tinta-900">
        <line
          x1="100"
          y1="108"
          x2="100"
          y2="54"
          strokeWidth="5"
          style={giro(((h % 12) + m / 60) * 30)}
        />
        <line
          x1="100"
          y1="112"
          x2="100"
          y2="32"
          strokeWidth="3"
          style={giro((m + s / 60) * 6)}
        />
      </g>
      {hora && (
        <line
          x1="100"
          y1="118"
          x2="100"
          y2="28"
          strokeWidth="1.2"
          strokeLinecap="round"
          className="stroke-municipal-500"
          style={giro(s * 6)}
        />
      )}
      <circle cx="100" cy="100" r="5" className="fill-tinta-900" />
      <circle cx="100" cy="100" r="2" className="fill-acento-400" />
    </svg>
  );
}

const DATOS = [
  { rotulo: "Cuándo", valor: "Jueves 10 de diciembre de 2026" },
  { rotulo: "Hora", valor: "19 h" },
  { rotulo: "Dónde", valor: "Mendoza y Maipú, San Miguel de Tucumán" },
];

/** Cierre: la invitación a la reinauguración. */
export function Reinauguracion() {
  return (
    <section
      id="reinauguracion"
      className="grano relative isolate overflow-hidden bg-acento-400 py-28 text-tinta-950 sm:py-40"
    >
      {/* Rayos art déco que giran muy despacio detrás del reloj. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[160vmax] -translate-x-1/2 -translate-y-1/2 animate-[girar_180s_linear_infinite] opacity-40"
        style={{
          background:
            "repeating-conic-gradient(from 0deg, rgb(255 255 255 / 0.55) 0deg 5deg, transparent 5deg 15deg)",
          maskImage: "radial-gradient(circle, black 0%, transparent 62%)",
        }}
      />

      <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 sm:px-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <Revelar>
            <p className="volanta">Te esperamos</p>
          </Revelar>
          <TituloRevelado
            texto="Nos vemos en la esquina de siempre"
            enfasis={["siempre"]}
            className="titulo mt-5 text-6xl sm:text-7xl lg:text-8xl"
          />
          <Revelar demora={250}>
            <p className="mt-8 max-w-lg text-lg leading-relaxed text-tinta-900/80">
              Vení a reencontrarte con el Mercado. Traé a quien te llevaba de
              la mano cuando eras chico, o a quien todavía no lo conoce.
            </p>
          </Revelar>

          <dl className="mt-12 grid gap-px overflow-hidden rounded-2xl bg-tinta-950/15 sm:grid-cols-3">
            {DATOS.map((d, i) => (
              <Revelar
                key={d.rotulo}
                demora={300 + i * 100}
                className="bg-acento-400 p-6"
              >
                <dt className="volanta text-tinta-900/60">{d.rotulo}</dt>
                <dd className="titulo mt-3 text-2xl leading-tight">{d.valor}</dd>
              </Revelar>
            ))}
          </dl>

          <Revelar demora={600}>
            <a
              href="https://www.google.com/maps/search/?api=1&query=Mercado+del+Norte+San+Miguel+de+Tucum%C3%A1n"
              target="_blank"
              rel="noopener noreferrer"
              className="group mt-10 inline-flex items-center gap-3 rounded-full bg-tinta-950 px-8 py-4 text-sm font-semibold text-white transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5 hover:bg-municipal-600"
            >
              Cómo llegar
              <span
                aria-hidden="true"
                className="transition-transform duration-500 ease-[var(--ease-salida)] group-hover:translate-x-1 group-hover:-translate-y-1"
              >
                ↗
              </span>
            </a>
          </Revelar>
        </div>

        <Revelar modo="foco" className="mx-auto w-full max-w-sm">
          <div className="relative aspect-square rounded-full shadow-[0_50px_90px_-30px_rgb(3_14_36/0.55)]">
            <RelojDeLaEsquina />
          </div>
          <p className="mt-6 text-center text-xs tracking-[0.22em] text-tinta-900/60 uppercase">
            La hora de la esquina, ahora mismo
          </p>
        </Revelar>
      </div>
    </section>
  );
}
