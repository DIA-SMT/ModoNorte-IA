"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";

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
 * El nuevo mercado. A la izquierda, la esquina: empieza como era en 1939 y,
 * al bajar, la de hoy la va cubriendo de arriba hacia abajo, desde el reloj
 * hasta la vereda.
 *
 * - Escritorio: la foto queda fija mientras el texto de la derecha sube, y la
 *   transformación ocupa ese tramo. Termina antes de que se acabe el texto;
 *   recién ahí la foto se va con el resto de la sección.
 * - Celular: la foto va arriba del texto y se transforma mientras cruza la
 *   pantalla.
 *
 * El avance va en `--avance`, de 0 (1939) a 1 (hoy), sobre el contenedor de
 * la foto.
 */
export function NuevoMercado() {
  const refGrilla = useRef<HTMLDivElement>(null);
  const refFoto = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const grilla = refGrilla.current;
    const foto = refFoto.current;
    if (!grilla || !foto) return;
    const escritorio = window.matchMedia("(min-width: 64rem)");
    let cuadro = 0;

    const medir = () => {
      cuadro = 0;
      let avance: number;
      if (escritorio.matches) {
        // Cuánto del tramo fijo ya pasó: 0 cuando la foto llega a su tope, 1
        // cuando el final del texto la alcanza y empieza a irse.
        const caja = grilla.getBoundingClientRect();
        const tope = parseFloat(getComputedStyle(foto).top) || 0;
        const tramo = Math.max(1, caja.height - foto.offsetHeight);
        const fijo = (tope - caja.top) / tramo;
        avance = (fijo - 0.04) / 0.8;
      } else {
        // Cuánto cruzó la foto la pantalla, de abajo hacia arriba.
        const caja = foto.getBoundingClientRect();
        const alto = window.innerHeight;
        avance = ((alto - caja.top) / (alto + caja.height) - 0.2) / 0.4;
      }
      avance = Math.min(1, Math.max(0, avance));
      foto.style.setProperty("--avance", avance.toFixed(4));
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };

    medir();
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    escritorio.addEventListener("change", pedir);
    return () => {
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
      escritorio.removeEventListener("change", pedir);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, []);

  return (
    // `overflow-clip` y no `overflow-hidden`: hidden convierte a la sección en
    // un contenedor con scroll propio y la foto deja de quedar fija.
    <section
      id="nuevo-mercado"
      className="relative overflow-clip bg-white py-28 sm:py-36"
    >
      <div
        ref={refGrilla}
        className="mx-auto grid max-w-7xl gap-16 px-5 sm:px-8 lg:grid-cols-[0.85fr_1fr] lg:gap-24"
      >
        <div
          ref={refFoto}
          className="lg:sticky lg:top-28 lg:self-start"
          style={{ "--avance": 0 } as CSSProperties}
        >
          <Revelar modo="cortina">
            {/* En escritorio el ancho se achica en pantallas bajas, para que
                la foto entera quepa debajo del encabezado mientras está fija. */}
            <figure className="grano relative aspect-[4/5] overflow-hidden rounded-sm bg-papel-200 lg:mx-auto lg:w-[min(100%,calc((100vh-10rem)*0.8))]">
              <Image
                src="/mercado/esquina-1939.webp"
                alt="La esquina del Mercado del Norte recién inaugurada, en 1939, con el reloj en la torre y el nombre sobre la entrada"
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                className="object-cover"
                style={{
                  transform: "scale(calc(1.1 - var(--avance) * 0.06))",
                }}
              />
              <Image
                src="/mercado/esquina-noche.webp"
                alt="La misma esquina hoy, restaurada e iluminada de noche, con el reloj encendido"
                fill
                sizes="(min-width: 1024px) 40vw, 100vw"
                className="object-cover"
                style={{
                  transform: "scale(calc(1.1 - var(--avance) * 0.06))",
                  // Hoy baja desde el reloj hasta la vereda.
                  clipPath: "inset(0 0 calc((1 - var(--avance)) * 100%) 0)",
                }}
              />
              {/* El borde del cambio: una línea de luz que baja con él. */}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 h-px -translate-y-1/2 bg-acento-400 shadow-[0_0_18px_4px_rgb(245_217_10/0.55)]"
                style={{
                  top: "calc(var(--avance) * 100%)",
                  opacity: "calc(min(var(--avance), 1 - var(--avance)) * 25)",
                }}
              />
              <figcaption className="absolute right-4 bottom-4 left-4 flex items-end justify-between text-[0.62rem] font-semibold tracking-[0.25em] text-white uppercase mix-blend-difference">
                <span>Mendoza y Maipú</span>
                <span>1939 → 2026</span>
              </figcaption>
            </figure>
          </Revelar>
          <p className="mt-3 text-[0.65rem] tracking-wider text-slate-400 lg:mx-auto lg:w-[min(100%,calc((100vh-10rem)*0.8))]">
            Fotos: 1939, archivo · hoy, AyC Revista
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
