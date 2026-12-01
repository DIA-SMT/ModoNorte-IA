import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { Revelar, TituloRevelado } from "@/components/movimiento/revelar";

/*
  Todo el texto de esta sección sale de la propuesta «MODO NORTE+» de la
  Dirección de Inteligencia Artificial (noviembre de 2026). El nombre está
  sujeto a validar su disponibilidad, como dice la propia propuesta.
*/

const SIGLA = [
  { letra: "M", palabra: "Modernización" },
  { letra: "O", palabra: "Oportunidades" },
  { letra: "D", palabra: "Digitalización" },
  { letra: "O", palabra: "Optimización" },
];

interface Espacio {
  numero: string;
  nombre: string;
  para: string;
  detalle: string;
  puntos: string[];
  href: string;
  cta: string;
  tinte: string;
  icono: ReactNode;
}

const ESPACIOS: Espacio[] = [
  {
    numero: "01",
    nombre: "Beneficios",
    para: "Para ciudadanos",
    detalle:
      "Una aplicación para atraer visitantes, incentivar el consumo y generar motivos para regresar al mercado.",
    puntos: [
      "Descuentos y promociones",
      "Fidelización y pasaporte digital",
      "Explorar el mercado",
      "Participación ciudadana",
    ],
    href: "/beneficios",
    cta: "Ver beneficios",
    tinte: "from-emerald-400/25 text-emerald-300",
    icono: (
      <path d="M8.5 3.5h7a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19V5a1.5 1.5 0 0 1 1.5-1.5ZM11 17.5h2" />
    ),
  },
  {
    numero: "02",
    nombre: "Negocios",
    para: "Para comerciantes",
    detalle:
      "Un espacio de trabajo digital para administrar, promocionar y mejorar cada negocio, con un asistente de IA que aprovecha la información de su propio local.",
    puntos: [
      "Costos y rentabilidad",
      "Fotografía y marketing con IA",
      "Clientes, opiniones y gestión",
      "Asistente y capacitación",
    ],
    href: "/negocios",
    cta: "Ver herramientas",
    tinte: "from-celeste-400/30 text-celeste-300",
    icono: (
      <path d="M4 9.5 5.5 4h13L20 9.5M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0M4 9.5V20h16V9.5M10 20v-5h4v5" />
    ),
  },
  {
    numero: "03",
    nombre: "Datos",
    para: "Para la gestión municipal",
    detalle:
      "Un tablero de indicadores agregados. La información individual de clientes y negocios se mantiene bajo acceso restringido.",
    puntos: [
      "Uso de beneficios",
      "Actividad de los comercios",
      "Satisfacción ciudadana",
      "Necesidades de capacitación",
    ],
    href: "/datos",
    cta: "Ver tablero",
    tinte: "from-acento-400/25 text-acento-300",
    icono: <path d="M4 20V10m5.33 10V6m5.34 14v-8M20 20V4M3 20h18" />,
  },
];

/**
 * MODO NORTE+: la plataforma digital del Mercado. La sigla se arma letra por
 * letra y de ella cuelgan los tres espacios; las líneas del árbol se dibujan
 * al entrar en pantalla.
 */
export function Ecosistema() {
  return (
    <section
      id="modo-norte"
      className="trama-deco relative overflow-hidden bg-tinta-950 py-28 text-white sm:py-36"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 h-[38rem] w-[70rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-municipal-500/25 blur-[120px]"
      />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <Revelar>
            <p className="titulo text-3xl tracking-tight sm:text-4xl">
              MODO NORTE<span className="text-acento-400">+</span>
            </p>
          </Revelar>
          <TituloRevelado
            texto="Un mercado histórico. Una nueva forma de crecer."
            enfasis={["crecer"]}
            className="titulo mt-6 text-4xl text-white sm:text-5xl lg:text-6xl"
          />
          <Revelar demora={250}>
            <p className="mx-auto mt-7 max-w-2xl text-lg leading-relaxed text-white/65">
              La reapertura es una oportunidad para impulsar el comercio
              local. La Municipalidad propone una plataforma digital, de acceso
              gratuito para ciudadanos y comercios adheridos, que combina
              beneficios, inteligencia artificial y herramientas de desarrollo
              comercial.
            </p>
          </Revelar>
        </div>

        {/* La sigla */}
        <ul className="mx-auto mt-16 grid max-w-4xl grid-cols-2 gap-px overflow-hidden rounded-3xl bg-white/10 lg:grid-cols-4">
          {SIGLA.map((s, i) => (
            <Revelar
              como="li"
              key={s.palabra}
              demora={i * 120}
              className="group bg-tinta-950 px-6 py-8 text-center transition-colors duration-500 hover:bg-tinta-900"
            >
              <span className="titulo block text-6xl text-acento-400 transition-transform duration-700 ease-[var(--ease-salida)] group-hover:-translate-y-1.5 sm:text-7xl">
                {s.letra}
              </span>
              <span className="mt-3 block text-sm font-medium tracking-wide text-white/75">
                {s.palabra}
              </span>
            </Revelar>
          ))}
        </ul>

        <Revelar className="mt-24 text-center">
          <h3 className="titulo text-3xl sm:text-4xl">
            Una sola plataforma, tres espacios
          </h3>
        </Revelar>

        {/* El tronco y las tres ramas. Sólo en escritorio. */}
        <Revelar className="mx-auto mt-8 hidden max-w-5xl lg:block" modo="foco">
          <svg
            viewBox="0 0 1000 110"
            fill="none"
            aria-hidden="true"
            className="h-24 w-full"
          >
            <g stroke="url(#rama)" strokeWidth="1.5" strokeLinecap="round">
              <path className="trazo" pathLength={1} d="M500 0V56" />
              {["M500 56H180q-14 0-14 14v40", "M500 56H820q14 0 14 14v40", "M500 56V110"].map(
                (d) => (
                  <path
                    key={d}
                    className="trazo"
                    pathLength={1}
                    style={{ "--demora": "500ms" } as CSSProperties}
                    d={d}
                  />
                ),
              )}
            </g>
            <circle cx="500" cy="56" r="4" fill="#f5d90a" />
            <defs>
              <linearGradient id="rama" x1="0" x2="1000" gradientUnits="userSpaceOnUse">
                <stop stopColor="#34d399" />
                <stop offset="0.5" stopColor="#33adff" />
                <stop offset="1" stopColor="#f5d90a" />
              </linearGradient>
            </defs>
          </svg>
        </Revelar>

        <ul className="mt-10 grid gap-5 lg:mt-0 lg:grid-cols-3">
          {ESPACIOS.map((e, i) => (
            <Revelar como="li" key={e.nombre} demora={i * 140 + 300}>
              <Link
                href={e.href}
                className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] p-8 backdrop-blur-sm transition-all duration-700 ease-[var(--ease-salida)] hover:-translate-y-2 hover:border-white/25 hover:bg-white/[0.07]"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-radial ${e.tinte} to-transparent opacity-0 blur-2xl transition-opacity duration-700 group-hover:opacity-100`}
                />
                <span className="relative flex items-center justify-between">
                  <span
                    className={`grid size-14 place-items-center rounded-2xl bg-linear-to-br ${e.tinte} to-white/5 ring-1 ring-white/10`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="size-7"
                      aria-hidden="true"
                    >
                      {e.icono}
                    </svg>
                  </span>
                  <span className="titulo text-2xl text-white/20">{e.numero}</span>
                </span>
                <p className="relative mt-8 text-xs font-semibold tracking-[0.2em] text-white/45 uppercase">
                  MODO NORTE+
                </p>
                <h4 className="titulo relative mt-1 text-4xl text-white">
                  {e.nombre}
                </h4>
                <p className="relative mt-2 text-sm font-medium text-white/50">
                  {e.para}
                </p>
                <p className="relative mt-5 leading-relaxed text-white/70">
                  {e.detalle}
                </p>
                <ul className="relative mt-6 space-y-2.5 text-sm text-white/60">
                  {e.puntos.map((p) => (
                    <li key={p} className="flex items-center gap-3">
                      <span className="h-px w-5 shrink-0 bg-white/30 transition-all duration-500 group-hover:w-8 group-hover:bg-acento-400" />
                      {p}
                    </li>
                  ))}
                </ul>
                <span className="relative mt-auto flex items-center gap-2 pt-9 text-sm font-semibold text-white">
                  {e.cta}
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-500 ease-[var(--ease-salida)] group-hover:translate-x-1.5"
                  >
                    →
                  </span>
                </span>
              </Link>
            </Revelar>
          ))}
        </ul>

        <Revelar demora={200}>
          <p className="mx-auto mt-12 flex max-w-xl items-center justify-center gap-4 text-center text-sm text-white/60">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="size-8 shrink-0 text-acento-400"
              aria-hidden="true"
            >
              <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z" />
            </svg>
            Acceso desde el celular mediante un código QR, sin descarga
            obligatoria.
          </p>
        </Revelar>
      </div>
    </section>
  );
}
