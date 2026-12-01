"use client";

import { useEffect, useState } from "react";

import {
  Revelar,
  TituloRevelado,
  useEnPantalla,
} from "@/components/movimiento/revelar";
import { cn } from "@/lib/cn";

const PASOS = [
  {
    titulo: "Comerciantes",
    accion: "Crean promociones",
    detalle:
      "Cada puesto carga sus ofertas del día en minutos, desde el celular.",
    // Posición del nodo sobre la órbita: arriba, derecha, abajo, izquierda.
    lugar: "left-1/2 top-[18%]",
  },
  {
    titulo: "Ciudadanos",
    accion: "Compran y opinan",
    detalle:
      "Los vecinos aprovechan los beneficios y dejan su opinión después de comprar.",
    lugar: "left-[82%] top-1/2",
  },
  {
    titulo: "Inteligencia artificial",
    accion: "Analiza resultados",
    detalle:
      "La IA lee qué funcionó, en qué horario y para quién, y lo traduce en sugerencias claras.",
    lugar: "left-1/2 top-[82%]",
  },
  {
    titulo: "Mejoras",
    accion: "Nuevas estrategias",
    detalle:
      "Con esas sugerencias cada comerciante ajusta su propuesta, y la rueda vuelve a girar.",
    lugar: "left-[18%] top-1/2",
  },
] as const;

const SEGUNDOS_POR_PASO = 3.2;

/**
 * El ciclo virtuoso: comerciantes → ciudadanos → IA → mejoras, alrededor del
 * crecimiento económico local. Un punto de luz recorre la órbita y va
 * encendiendo cada paso; también se puede elegir uno a mano.
 */
export function Ciclo() {
  const { ref, visible } = useEnPantalla<HTMLDivElement>("0px 0px -25% 0px");
  // Cuartos de vuelta acumulados: nunca baja, así el punto siempre avanza en
  // sentido horario aunque se salte de un paso a otro.
  const [vuelta, setVuelta] = useState(0);
  const [pausado, setPausado] = useState(false);
  const activo = vuelta % 4;

  useEffect(() => {
    if (!visible || pausado) return;
    const reloj = setInterval(
      () => setVuelta((v) => v + 1),
      SEGUNDOS_POR_PASO * 1000,
    );
    return () => clearInterval(reloj);
  }, [visible, pausado]);

  const irA = (i: number) =>
    setVuelta((v) => v + ((i - (v % 4) + 4) % 4));

  return (
    <section className="relative overflow-hidden bg-papel-50 py-28 sm:py-36">
      <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 sm:px-8 lg:grid-cols-[1fr_1.1fr] lg:gap-10">
        <div>
          <Revelar>
            <p className="volanta text-municipal-600">Cómo funciona</p>
          </Revelar>
          <TituloRevelado
            texto="Una rueda que hace crecer al barrio"
            enfasis={["crecer"]}
            className="titulo mt-5 text-5xl text-tinta-900 sm:text-6xl"
          />
          <Revelar demora={200}>
            <p className="mt-7 max-w-md text-lg leading-relaxed text-slate-600">
              Cada compra deja una señal. La plataforma la convierte en
              aprendizaje para el comerciante, y ese aprendizaje vuelve al
              vecino como una mejor propuesta.
            </p>
          </Revelar>

          <ol
            className="mt-10 space-y-1"
            onMouseEnter={() => setPausado(true)}
            onMouseLeave={() => setPausado(false)}
          >
            {PASOS.map((paso, i) => (
              <Revelar como="li" key={paso.titulo} demora={300 + i * 90}>
                <button
                  type="button"
                  onClick={() => irA(i)}
                  aria-current={activo === i ? "step" : undefined}
                  className="group relative flex w-full gap-5 rounded-2xl px-4 py-4 text-left transition-colors duration-500 hover:bg-tinta-900/[0.03]"
                >
                  <span
                    className={cn(
                      "titulo mt-0.5 w-8 shrink-0 text-2xl tabular-nums transition-colors duration-500",
                      activo === i ? "text-municipal-500" : "text-papel-400",
                    )}
                  >
                    0{i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block font-semibold transition-colors duration-500",
                        activo === i ? "text-tinta-900" : "text-slate-500",
                      )}
                    >
                      {paso.titulo}{" "}
                      <span className="font-normal text-slate-400">
                        — {paso.accion.toLowerCase()}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "grid transition-[grid-template-rows,opacity] duration-700 ease-[var(--ease-salida)]",
                        activo === i
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0",
                      )}
                    >
                      <span className="overflow-hidden">
                        <span className="block pt-1.5 text-[0.95rem] leading-relaxed text-slate-600">
                          {paso.detalle}
                        </span>
                      </span>
                    </span>
                  </span>
                  {/* Barrita que se llena mientras dura el paso. */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-4 left-0 w-0.5 overflow-hidden rounded bg-tinta-900/10"
                  >
                    <span
                      key={vuelta}
                      className={cn(
                        "block h-full w-full origin-top bg-municipal-500",
                        activo === i && !pausado
                          ? "animate-[llenar_linear_forwards]"
                          : activo === i
                            ? "scale-y-100"
                            : "scale-y-0",
                      )}
                      style={{ animationDuration: `${SEGUNDOS_POR_PASO}s` }}
                    />
                  </span>
                </button>
              </Revelar>
            ))}
          </ol>
        </div>

        {/* La órbita */}
        <div
          ref={ref}
          data-visible={visible}
          className="relative mx-auto aspect-square w-full max-w-[36rem]"
        >
          <svg
            viewBox="0 0 100 100"
            fill="none"
            aria-hidden="true"
            className="absolute inset-0 size-full -rotate-90"
          >
            <circle
              cx="50"
              cy="50"
              r="32"
              pathLength={1}
              className="trazo stroke-tinta-900/15"
              strokeWidth="0.35"
              style={{ transitionDuration: "2.4s" }}
            />
          </svg>
          <svg
            viewBox="0 0 100 100"
            fill="none"
            aria-hidden="true"
            className={cn(
              "absolute inset-0 size-full transition-opacity delay-[1.6s] duration-1000",
              visible ? "opacity-100" : "opacity-0",
            )}
          >
            {[45, 135, 225, 315].map((grados) => {
              const rad = (grados * Math.PI) / 180;
              return (
                <path
                  key={grados}
                  d="M-1.5 -1.7 1.1 0 -1.5 1.7"
                  className="stroke-tinta-900/35"
                  strokeWidth="0.45"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  transform={`translate(${50 + 32 * Math.sin(rad)} ${50 - 32 * Math.cos(rad)}) rotate(${grados})`}
                />
              );
            })}
          </svg>

          {/* El punto de luz: gira un cuarto de vuelta por paso. */}
          <div
            aria-hidden="true"
            className={cn(
              "absolute inset-0 transition-[transform,opacity] ease-[var(--ease-suave)]",
              visible ? "opacity-100" : "opacity-0",
            )}
            style={{
              transform: `rotate(${vuelta * 90}deg)`,
              transitionDuration: "1.8s, 1s",
            }}
          >
            <span className="absolute top-[18%] left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-acento-400 shadow-[0_0_0_6px_rgb(245_217_10/0.25),0_0_28px_6px_rgb(245_217_10/0.6)]" />
          </div>

          {/* Centro */}
          <div
            className={cn(
              "absolute top-1/2 left-1/2 grid size-[36%] -translate-x-1/2 -translate-y-1/2 place-items-center transition-[opacity,scale] delay-500 duration-[1.4s] ease-[var(--ease-salida)]",
              visible ? "scale-100 opacity-100" : "scale-75 opacity-0",
            )}
          >
            <span
              aria-hidden="true"
              className="absolute inset-0 animate-[girar_60s_linear_infinite] rounded-full border border-dashed border-municipal-500/50"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 animate-[latir_4s_ease-in-out_infinite] rounded-full bg-municipal-500/15"
            />
            <span className="absolute inset-[7%] rounded-full bg-linear-to-br from-municipal-500 to-tinta-800 shadow-[0_18px_50px_-12px_rgb(5_103_242/0.6)]" />
            <p className="titulo relative px-2 text-center text-[clamp(0.95rem,2.6vw,1.6rem)] leading-[1.05] text-white">
              Crecimiento
              <br />
              <span className="italic">económico</span>
              <br />
              local
            </p>
          </div>

          {/* Nodos */}
          {PASOS.map((paso, i) => (
            <button
              key={paso.titulo}
              type="button"
              onClick={() => irA(i)}
              className={cn(
                "absolute w-[7.6rem] -translate-x-1/2 -translate-y-1/2 rounded-2xl border px-3 py-3 text-center transition-all duration-700 ease-[var(--ease-salida)] sm:w-44 sm:px-4 sm:py-4",
                paso.lugar,
                visible ? "opacity-100" : "opacity-0",
                activo === i
                  ? "scale-105 border-tinta-900 bg-tinta-900 text-white shadow-[0_24px_50px_-18px_rgb(5_23_55/0.7)]"
                  : "border-tinta-900/10 bg-white text-tinta-900 shadow-[0_10px_30px_-18px_rgb(5_23_55/0.4)] hover:border-tinta-900/30",
              )}
              style={{ transitionDelay: visible ? "0ms" : `${i * 120}ms` }}
            >
              <span className="block text-[0.82rem] leading-tight font-semibold sm:text-base">
                {paso.titulo}
              </span>
              <span
                className={cn(
                  "mt-1 block text-[0.7rem] leading-tight transition-colors duration-700 sm:text-sm",
                  activo === i ? "text-white/65" : "text-slate-500",
                )}
              >
                {paso.accion}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
