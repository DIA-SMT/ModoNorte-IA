"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { useProgreso } from "@/components/movimiento/progreso";
import {
  Revelar,
  TituloRevelado,
  useEnPantalla,
} from "@/components/movimiento/revelar";
import { CIFRAS } from "@/lib/contenido";

/** Número que cuenta desde cero cuando entra en pantalla. */
function Contador({ hasta }: { hasta: number }) {
  const { ref, visible } = useEnPantalla<HTMLSpanElement>();
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!visible) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(hasta);
      return;
    }
    const inicio = performance.now();
    const duracion = 1800;
    let cuadro = 0;
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / duracion);
      setN(Math.round(hasta * (1 - Math.pow(1 - t, 4))));
      if (t < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [visible, hasta]);

  return (
    <span ref={ref} className="tabular-nums">
      {n.toLocaleString("es-AR")}
    </span>
  );
}

const ESPACIOS = [
  {
    titulo: "Patio de comidas",
    texto:
      "En la planta alta, bajo una lucarna de más de mil metros cuadrados que deja entrar el cielo tucumano.",
  },
  {
    titulo: "Dos niveles de locales",
    texto:
      "Comercios e islas en planta baja y alta, unidos por escaleras mecánicas y ascensores.",
  },
  {
    titulo: "Espacio cultural",
    texto:
      "Un lugar municipal para muestras y actividades, además de juegos y recreación para la familia.",
  },
  {
    titulo: "La fachada de 1939",
    texto:
      "Restaurada con sus líneas modernas, sus accesos art déco y el reloj otra vez en hora.",
  },
];

/**
 * El nuevo mercado. A la izquierda, la torre del reloj: empieza como una foto
 * vieja en sepia y, al bajar, el color la va cubriendo de arriba hacia abajo.
 */
export function NuevoMercado() {
  const ref = useProgreso<HTMLElement>("atravesar");
  // En celular la foto va arriba del texto y se va de la pantalla al
  // principio del recorrido de la sección: ahí el color sigue el paso de la
  // propia foto. En escritorio queda fija al costado y sigue el de la sección.
  const refFoto = useProgreso<HTMLDivElement>("atravesar", undefined, "--q");

  return (
    <section
      id="nuevo-mercado"
      ref={ref}
      className="relative overflow-hidden bg-white py-28 sm:py-36"
    >
      <div className="mx-auto grid max-w-7xl gap-16 px-5 sm:px-8 lg:grid-cols-[0.85fr_1fr] lg:gap-24">
        <div
          ref={refFoto}
          className="[--color:clamp(0,(var(--q,0)_-_0.2)/0.4,1)] lg:sticky lg:top-28 lg:self-start lg:[--color:clamp(0,(var(--p,0)_-_0.25)/0.35,1)]"
        >
          <Revelar modo="cortina">
            <figure className="grano relative aspect-[4/5] overflow-hidden rounded-sm bg-papel-200">
              <Image
                src="/mercado/esquina-noche-sepia.webp"
                alt=""
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                className="object-cover"
                style={{
                  transform: "scale(calc(1.12 - var(--p, 0) * 0.1))",
                }}
              />
              <Image
                src="/mercado/esquina-noche.webp"
                alt="La esquina del Mercado del Norte iluminada de noche, con el reloj encendido"
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                className="object-cover"
                style={{
                  transform: "scale(calc(1.12 - var(--p, 0) * 0.1))",
                  // El color baja desde el reloj hasta la vereda.
                  clipPath: "inset(0 0 calc((1 - var(--color, 0)) * 100%) 0)",
                }}
              />
              <figcaption className="absolute right-4 bottom-4 left-4 flex items-end justify-between text-[0.62rem] font-semibold tracking-[0.25em] text-white uppercase mix-blend-difference">
                <span>Mendoza y Maipú</span>
                <span>1939 → 2026</span>
              </figcaption>
            </figure>
          </Revelar>
          <p className="mt-3 text-[0.65rem] tracking-wider text-slate-400">
            Foto: AyC Revista
          </p>
        </div>

        <div>
          <Revelar>
            <p className="volanta text-municipal-600">El nuevo mercado</p>
          </Revelar>
          <TituloRevelado
            texto="El mismo edificio, una vida nueva"
            enfasis={["nueva"]}
            className="titulo mt-5 text-5xl text-tinta-900 sm:text-6xl lg:text-7xl"
          />
          <Revelar demora={200}>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-slate-600">
              La obra conservó lo que hace único al Mercado —su esquina
              escalonada, su techo en diente de sierra, su luz cenital— y lo
              preparó para los próximos ochenta años.
            </p>
          </Revelar>

          <dl className="mt-14 grid grid-cols-2 gap-x-8 gap-y-10 border-t border-tinta-900/10 pt-10 sm:grid-cols-3">
            {CIFRAS.map((c, i) => (
              <Revelar key={c.rotulo} demora={i * 80}>
                <dd className="titulo text-4xl whitespace-nowrap text-tinta-900 sm:text-5xl">
                  {"prefijo" in c && (
                    <span className="text-municipal-500">{c.prefijo}</span>
                  )}
                  <Contador hasta={c.valor} />
                  <span className="text-xl text-slate-400">{c.sufijo}</span>
                </dd>
                <dt className="mt-3 text-sm font-semibold text-tinta-900">
                  {c.rotulo}
                  <span className="block font-normal text-slate-500">
                    {c.detalle}
                  </span>
                </dt>
              </Revelar>
            ))}
          </dl>

          <ul className="mt-16 divide-y divide-tinta-900/10 border-y border-tinta-900/10">
            {ESPACIOS.map((e, i) => (
              <Revelar como="li" key={e.titulo} demora={i * 70}>
                <div className="group grid gap-2 py-7 transition-[padding] duration-700 ease-[var(--ease-salida)] hover:pl-4 sm:grid-cols-[4rem_14rem_1fr] sm:items-baseline sm:gap-6">
                  <span className="titulo text-xl text-papel-400 transition-colors duration-500 group-hover:text-municipal-500">
                    0{i + 1}
                  </span>
                  <h3 className="titulo text-2xl text-tinta-900">{e.titulo}</h3>
                  <p className="leading-relaxed text-slate-600">{e.texto}</p>
                </div>
              </Revelar>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
