import type { CSSProperties } from "react";

import { Revelar, TituloRevelado } from "@/components/movimiento/revelar";

/*
  «Un sistema sostenible y seguro»: página 3 de la propuesta MODO NORTE+.
  Los textos siguen a la propuesta; no se agregan promesas que no estén ahí.
*/

const ROLES = [
  { quien: "La Municipalidad", que: "aporta la tecnología" },
  { quien: "Los comerciantes", que: "generan las oportunidades" },
  { quien: "Los ciudadanos", que: "reciben los beneficios" },
];

const VALIDACION = [
  "Compra y comprobante",
  "QR único y temporal",
  "Confirmación del cliente",
  "Acreditación o canje",
];

const MECANISMOS = [
  {
    nombre: "Puntos propios del local",
    texto:
      "Se acumulan con compras válidas y se canjean en el mismo comercio. No son dinero ni se transfieren.",
  },
  {
    nombre: "Pasaporte MODO NORTE+",
    texto:
      "Logros por visitar y descubrir locales. Beneficios previamente ofrecidos, sin generar deuda municipal.",
  },
];

const ETAPAS = [
  {
    nombre: "Lanzamiento",
    texto: "Web app, directorio, cupones y alta de comercios mediante QR.",
  },
  {
    nombre: "Herramientas IA",
    texto: "Costos, fotografía, marketing, asistencia y capacitación.",
  },
  {
    nombre: "Consolidación",
    texto: "Puntos por local, pasaporte, gestión comercial e indicadores.",
  },
];

export function Sistema() {
  return (
    <section id="sistema" className="relative overflow-hidden bg-white py-28 sm:py-36">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="max-w-3xl">
          <Revelar>
            <p className="volanta text-municipal-600">Reglas claras</p>
          </Revelar>
          <TituloRevelado
            texto="Un sistema sostenible y seguro"
            enfasis={["seguro"]}
            className="titulo mt-5 text-5xl text-tinta-900 sm:text-6xl"
          />
        </div>

        {/* Quién hace qué */}
        <ul className="mt-14 grid gap-px overflow-hidden rounded-3xl bg-tinta-900/10 md:grid-cols-3">
          {ROLES.map((r, i) => (
            <Revelar
              como="li"
              key={r.quien}
              demora={i * 120}
              className="bg-papel-50 p-8"
            >
              <span className="titulo text-5xl text-papel-300">0{i + 1}</span>
              <p className="titulo mt-6 text-2xl text-tinta-900">{r.quien}</p>
              <p className="mt-1 text-lg text-slate-600">{r.que}.</p>
            </Revelar>
          ))}
        </ul>

        <div className="mt-20 grid gap-14 lg:grid-cols-2 lg:gap-20">
          <Revelar>
            <h3 className="titulo text-3xl text-tinta-900">
              ¿Quién financia los beneficios?
            </h3>
            <p className="mt-5 leading-relaxed text-slate-600">
              Cada local financia sus descuentos y recompensas, definiendo
              cupos, topes, vigencia y condiciones. La Municipalidad sostiene
              la plataforma, no los canjes ordinarios. Las campañas especiales
              podrán contar con patrocinadores o financiamiento municipal
              previamente autorizado y presupuestado.
            </p>
            <p className="mt-5 border-l-2 border-acento-400 pl-5 leading-relaxed text-slate-600">
              Los comercios conservan el control de sus precios, ofertas y
              decisiones comerciales.
            </p>
          </Revelar>

          <div>
            <Revelar>
              <h3 className="titulo text-3xl text-tinta-900">
                Dos mecanismos de fidelización
              </h3>
            </Revelar>
            <ul className="mt-6 space-y-4">
              {MECANISMOS.map((m, i) => (
                <Revelar
                  como="li"
                  key={m.nombre}
                  demora={i * 120}
                  className="rounded-2xl border border-tinta-900/10 p-6 transition-all duration-500 hover:-translate-y-1 hover:border-municipal-500/40 hover:shadow-[0_20px_40px_-25px_rgb(5_103_242/0.5)]"
                >
                  <p className="font-semibold text-tinta-900">{m.nombre}</p>
                  <p className="mt-2 leading-relaxed text-slate-600">{m.texto}</p>
                </Revelar>
              ))}
            </ul>
          </div>
        </div>

        {/* Validación: cuatro pasos unidos por una línea que se dibuja. */}
        <Revelar className="mt-20 rounded-3xl bg-tinta-950 p-8 text-white sm:p-12">
          <h3 className="titulo text-3xl">Validación y prevención de abusos</h3>
          <ol className="relative mt-12 grid gap-10 md:grid-cols-4 md:gap-6">
            <svg
              aria-hidden="true"
              viewBox="0 0 100 2"
              preserveAspectRatio="none"
              className="absolute top-5 left-[12.5%] hidden h-0.5 w-3/4 md:block"
            >
              <path
                d="M0 1H100"
                pathLength={1}
                className="trazo stroke-acento-400"
                strokeWidth="2"
                style={{ "--demora": "300ms", transitionDuration: "2.2s" } as CSSProperties}
              />
            </svg>
            {VALIDACION.map((paso, i) => (
              <li key={paso} className="relative flex items-center gap-4 md:flex-col md:text-center">
                <span className="titulo grid size-10 shrink-0 place-items-center rounded-full bg-acento-400 text-tinta-950 ring-8 ring-tinta-950">
                  {i + 1}
                </span>
                <span className="font-medium text-white/90">{paso}</span>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-4xl text-sm leading-relaxed text-white/60">
            Códigos de un solo uso, cuentas verificadas, límites por usuario,
            registro de comprobantes, reversión de compras anuladas y canjes
            sin duplicación. Auditorías selectivas y alertas de IA ante compras
            ficticias o patrones anómalos, siempre con revisión humana. Los QR
            no sustituyen la comprobación de una venta real.
          </p>
        </Revelar>

        {/* Etapas */}
        <div className="mt-20">
          <Revelar>
            <h3 className="titulo text-3xl text-tinta-900">
              Implementación progresiva
            </h3>
          </Revelar>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {ETAPAS.map((e, i) => (
              <Revelar
                como="li"
                key={e.nombre}
                demora={i * 140}
                className="group relative overflow-hidden rounded-3xl border border-tinta-900/10 bg-papel-50 p-8"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-municipal-500 transition-transform duration-700 ease-[var(--ease-salida)] group-hover:scale-x-100"
                />
                <span className="text-xs font-semibold tracking-[0.2em] text-municipal-600 uppercase">
                  Etapa 0{i + 1}
                </span>
                <p className="titulo mt-3 text-3xl text-tinta-900">{e.nombre}</p>
                <p className="mt-3 leading-relaxed text-slate-600">{e.texto}</p>
              </Revelar>
            ))}
          </ol>
          <Revelar demora={200}>
            <p className="mt-8 max-w-4xl text-sm leading-relaxed text-slate-500">
              El aporte municipal: infraestructura tecnológica, herramientas de
              IA, soporte, capacitación, difusión y administración del programa.
              En la etapa inicial no se prevén puntos compartidos con valor
              económico.
            </p>
          </Revelar>
        </div>
      </div>
    </section>
  );
}
