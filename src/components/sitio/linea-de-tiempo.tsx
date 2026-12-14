"use client";

import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as EventoDeMouse,
  type ReactNode,
} from "react";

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

function Lamina({
  hito,
  indice,
  activa,
}: {
  hito: Hito;
  indice: number;
  activa: boolean;
}) {
  const memoria = hito.epoca === "memoria";
  return (
    <div
      className={cn(
        "grano relative aspect-[3/2] overflow-hidden rounded-sm",
        memoria
          ? "bg-papel-200 text-papel-800"
          : "bg-linear-to-br from-municipal-600 to-tinta-900 text-white",
      )}
    >
      {hito.foto ? (
        <>
          {/* Las fotos viejas van en sepia y recuperan su tono al llegar al centro. */}
          <Image
            src={hito.foto}
            alt={hito.pie ?? ""}
            fill
            sizes="(min-width: 1024px) 22rem, 64vw"
            className={cn(
              "object-cover transition-[filter,scale] duration-[1.4s] ease-[var(--ease-salida)]",
              memoria && !activa && "contrast-[0.95] sepia-[0.7]",
              activa && "scale-105",
            )}
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-linear-to-t from-black/65 via-transparent to-black/25"
          />
          {hito.pie && (
            <span className="absolute right-4 bottom-3 left-4 text-[0.6rem] leading-snug font-medium text-white/90 lg:right-6 lg:bottom-5 lg:left-6 lg:text-[0.68rem]">
              {hito.pie}
            </span>
          )}
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className={cn(
              "titulo absolute -right-3 -bottom-8 text-[8rem] leading-none select-none",
              memoria ? "text-papel-300" : "text-white/10",
            )}
          >
            {hito.anio.slice(2)}
          </span>
          <span
            className={cn(
              "absolute top-1/2 left-[30%] grid aspect-square h-[62%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border",
              memoria
                ? "border-papel-600/50 bg-papel-100"
                : "border-white/40 bg-tinta-900/60",
            )}
          >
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
        </>
      )}
      {/* Marco fino por dentro, de álbum. */}
      <span
        aria-hidden="true"
        className="absolute inset-2 border border-white/35 lg:inset-3"
      />
      <span className="absolute top-4 right-5 text-[0.55rem] font-semibold tracking-[0.3em] text-white/85 uppercase lg:top-6 lg:right-7 lg:text-[0.6rem]">
        Lámina {String(indice + 1).padStart(2, "0")}
      </span>
    </div>
  );
}

/** La lámina con su año abajo, como una foto de álbum. */
function Tarjeta({
  hito,
  indice,
  activa,
}: {
  hito: Hito;
  indice: number;
  activa: boolean;
}) {
  const memoria = hito.epoca === "memoria";
  return (
    <div
      className={cn(
        "p-2 pb-0 transition-shadow duration-700 lg:p-2.5 lg:pb-0",
        memoria ? "bg-papel-50" : "bg-white",
        activa
          ? "shadow-[0_30px_60px_-24px_rgb(3_14_36/0.6)]"
          : "shadow-[0_20px_40px_-24px_rgb(77_61_40/0.5)]",
      )}
    >
      <Lamina hito={hito} indice={indice} activa={activa} />
      <p className="flex h-14 items-center gap-2.5 px-1.5 lg:h-[3.75rem] lg:gap-3">
        {hito.prefijo && (
          <span className="text-[0.55rem] leading-tight font-semibold tracking-[0.2em] text-slate-500 uppercase lg:text-[0.62rem]">
            {hito.prefijo}
          </span>
        )}
        <span
          className={cn(
            "titulo text-[2rem] tabular-nums lg:text-[2.6rem]",
            memoria ? "text-papel-800" : "text-municipal-600",
          )}
        >
          {hito.anio}
        </span>
      </p>
    </div>
  );
}

/** Lo que se cuenta del hito, escrito sobre la superficie del planeta. */
function Relato({ hito, visible }: { hito: Hito; visible: boolean }) {
  return (
    <div
      aria-hidden={!visible}
      className={cn(
        "mx-auto max-w-xl text-center transition-[opacity,translate] ease-[var(--ease-salida)] [grid-area:1/1]",
        visible
          ? "translate-y-0 opacity-100 duration-700"
          : "pointer-events-none translate-y-3 opacity-0 duration-300",
      )}
    >
      <h3 className="titulo text-[1.7rem] text-white sm:text-4xl lg:text-[2.5rem]">
        {hito.titulo}
      </h3>
      <p className="mt-3 text-[0.94rem] leading-relaxed text-papel-100/80 lg:mt-4 lg:text-lg">
        {hito.texto}
      </p>
      {hito.cita && (
        <figure className="mt-4 lg:mt-6">
          <span
            aria-hidden="true"
            className="mx-auto block h-px w-10 bg-acento-400"
          />
          <blockquote className="titulo mt-4 text-lg leading-snug text-papel-50 italic lg:text-xl">
            «{hito.cita.texto}»
          </blockquote>
          <figcaption className="mt-2 text-xs tracking-wide text-papel-300/70">
            {hito.cita.autor}
          </figcaption>
        </figure>
      )}
    </div>
  );
}

const valorAbsoluto = "max(var(--i) - var(--f), var(--f) - var(--i))";

/**
 * La línea de tiempo como un planeta que gira. Las láminas se paran sobre su
 * borde y el relato del hito actual se lee sobre su superficie; el planeta
 * pasa del sepia al azul noche a medida que se llega al presente.
 *
 * - Escritorio: la sección queda fija y el scroll vertical hace girar el
 *   planeta.
 * - Celular: el planeta gira deslizando a los costados (un carril con scroll
 *   horizontal nativo y snap, invisible, encima de todo). El scroll vertical
 *   pasa de largo: quien quiere seguir bajando no tiene que recorrer la
 *   historia entera.
 */
export function LineaDeTiempo() {
  const total = HITOS.length;
  const [actual, setActual] = useState(0);
  const [deslizo, setDeslizo] = useState(false);
  const envolturaRef = useRef<HTMLDivElement>(null);
  const escenarioRef = useRef<HTMLDivElement>(null);
  const carrilRef = useRef<HTMLDivElement>(null);
  const discoRef = useRef<HTMLDivElement>(null);
  const tarjetaRef = useRef<HTMLDivElement>(null);
  const tarjetasRef = useRef<(HTMLDivElement | null)[]>([]);
  /** Si el último gesto fue un arrastre, el click que lo cierra no cuenta. */
  const movidoRef = useRef(false);

  useEffect(() => {
    const envoltura = envolturaRef.current;
    const escenario = escenarioRef.current;
    const carril = carrilRef.current;
    const disco = discoRef.current;
    const tarjeta = tarjetaRef.current;
    if (!envoltura || !escenario || !carril || !disco || !tarjeta) return;

    const escritorio = window.matchMedia("(min-width: 64rem)");
    let cuadro = 0;
    let ultimo = -1;

    // El ángulo entre dos láminas sale de su ancho y del radio del planeta,
    // así quedan siempre a la misma distancia sin importar la pantalla.
    const ajustarPaso = () => {
      const radio = disco.offsetWidth / 2;
      const hueco = escritorio.matches ? 88 : 6;
      const paso = (tarjeta.offsetWidth + hueco) / Math.max(1, radio);
      escenario.style.setProperty("--paso", `${paso.toFixed(4)}rad`);
    };

    const medir = () => {
      cuadro = 0;
      let f: number;
      if (escritorio.matches) {
        const caja = envoltura.getBoundingClientRect();
        const p = -caja.top / Math.max(1, caja.height - window.innerHeight);
        f = Math.min(1, Math.max(0, p)) * (total - 1);
      } else {
        f = carril.scrollLeft / Math.max(1, carril.clientWidth);
        f = Math.min(total - 1, Math.max(0, f));
      }
      escenario.style.setProperty("--f", f.toFixed(4));
      escenario.style.setProperty("--p", (f / (total - 1)).toFixed(4));
      const i = Math.round(f);
      if (i !== ultimo) {
        ultimo = i;
        setActual(i);
      }
      if (f > 0.3) setDeslizo(true);
    };

    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };
    const redimensionar = () => {
      ajustarPaso();
      pedir();
    };

    /** El scroll de la página que deja el planeta en `f`. */
    const scrollPara = (f: number) => {
      const caja = envoltura.getBoundingClientRect();
      const recorrido = caja.height - window.innerHeight;
      return window.scrollY + caja.top + (f / (total - 1)) * recorrido;
    };

    // Escritorio: arrastrar con el mouse hace girar el planeta. Mueve el
    // mismo scroll que la ruedita, así todo lo demás sigue igual; al soltar,
    // el planeta se acomoda en la lámina más cercana. En celular el carril
    // ya da el deslizamiento con el dedo.
    let arrastre: { id: number; x: number; f: number; movido: boolean } | null = null;

    const fActual = () => parseFloat(escenario.style.getPropertyValue("--f")) || 0;

    const empezar = (e: PointerEvent) => {
      if (!escritorio.matches || e.pointerType === "touch" || e.button !== 0) return;
      if ((e.target as Element).closest("button, a")) return;
      movidoRef.current = false;
      arrastre = { id: e.pointerId, x: e.clientX, f: fActual(), movido: false };
    };

    const mover = (e: PointerEvent) => {
      if (!arrastre || e.pointerId !== arrastre.id) return;
      const dx = e.clientX - arrastre.x;
      if (!arrastre.movido) {
        if (Math.abs(dx) < 6) return;
        arrastre.movido = true;
        movidoRef.current = true;
        escenario.setPointerCapture(e.pointerId);
        escenario.dataset.arrastrando = "";
      }
      // Una lámina por cada ancho de lámina arrastrado: la foto acompaña
      // al puntero.
      const porLamina = tarjeta.offsetWidth + 88;
      const f = Math.min(total - 1, Math.max(0, arrastre.f - dx / porLamina));
      window.scrollTo({ top: scrollPara(f), behavior: "instant" });
    };

    const soltar = (e: PointerEvent) => {
      if (!arrastre || e.pointerId !== arrastre.id) return;
      const { f: inicio, movido } = arrastre;
      arrastre = null;
      if (!movido) return;
      delete escenario.dataset.arrastrando;
      if (escenario.hasPointerCapture(e.pointerId)) {
        escenario.releasePointerCapture(e.pointerId);
      }
      // Con un tirón corto ya alcanza para pasar a la siguiente.
      const f = fActual();
      const sesgo = f > inicio ? 0.3 : f < inicio ? -0.3 : 0;
      const destino = Math.min(total - 1, Math.max(0, Math.round(f + sesgo)));
      window.scrollTo({ top: scrollPara(destino), behavior: "smooth" });
    };

    ajustarPaso();
    medir();
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", redimensionar);
    carril.addEventListener("scroll", pedir, { passive: true });
    escritorio.addEventListener("change", redimensionar);
    escenario.addEventListener("pointerdown", empezar);
    escenario.addEventListener("pointermove", mover);
    escenario.addEventListener("pointerup", soltar);
    escenario.addEventListener("pointercancel", soltar);
    return () => {
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", redimensionar);
      carril.removeEventListener("scroll", pedir);
      escritorio.removeEventListener("change", redimensionar);
      escenario.removeEventListener("pointerdown", empezar);
      escenario.removeEventListener("pointermove", mover);
      escenario.removeEventListener("pointerup", soltar);
      escenario.removeEventListener("pointercancel", soltar);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, [total]);

  /** Lleva el planeta hasta el hito `i`. */
  const ir = (i: number) => {
    const destino = Math.min(total - 1, Math.max(0, i));
    const carril = carrilRef.current;
    const envoltura = envolturaRef.current;
    if (!carril || !envoltura) return;
    if (window.matchMedia("(min-width: 64rem)").matches) {
      const caja = envoltura.getBoundingClientRect();
      const recorrido = caja.height - window.innerHeight;
      window.scrollTo({
        top: window.scrollY + caja.top + (destino / (total - 1)) * recorrido,
        behavior: "smooth",
      });
    } else {
      carril.scrollTo({ left: destino * carril.clientWidth, behavior: "smooth" });
    }
  };

  /**
   * Un click sobre una lámina de costado la trae al centro. Las láminas no
   * reciben eventos (en celular el carril va encima), así que se busca la que
   * quedó debajo del puntero; como giradas sus cajas se pisan, gana la de
   * centro más cercano.
   */
  const alClickear = (e: EventoDeMouse) => {
    if (movidoRef.current) {
      movidoRef.current = false;
      return;
    }
    if ((e.target as Element).closest("button, a")) return;

    let tocada = -1;
    let cercania = Infinity;
    tarjetasRef.current.forEach((tarjeta, i) => {
      if (!tarjeta?.parentElement) return;
      if (parseFloat(getComputedStyle(tarjeta.parentElement).opacity) < 0.3) return;
      const caja = tarjeta.getBoundingClientRect();
      const adentro =
        e.clientX >= caja.left &&
        e.clientX <= caja.right &&
        e.clientY >= caja.top &&
        e.clientY <= caja.bottom;
      if (!adentro) return;
      const d = Math.hypot(
        e.clientX - (caja.left + caja.width / 2),
        e.clientY - (caja.top + caja.height / 2),
      );
      if (d < cercania) {
        cercania = d;
        tocada = i;
      }
    });
    if (tocada >= 0 && tocada !== actual) ir(tocada);
  };

  return (
    <section id="historia" className="relative bg-papel-100">
      {/* Encabezado */}
      <div className="mx-auto max-w-7xl px-5 pt-28 pb-4 sm:px-8 sm:pt-36 lg:pb-16">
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

      <div
        ref={envolturaRef}
        className="relative lg:h-(--largo)"
        style={{ "--largo": `${total * 50}vh` } as CSSProperties}
      >
        <div
          ref={escenarioRef}
          onClick={alClickear}
          onDragStart={(e) => e.preventDefault()}
          className="mundo relative flex min-h-svh flex-col overflow-hidden lg:sticky lg:top-0 lg:h-screen lg:min-h-0 lg:cursor-grab lg:select-none lg:data-arrastrando:cursor-grabbing"
          style={
            {
              "--f": 0,
              "--p": 0,
              "--paso": "0.62rad",
              background:
                "color-mix(in oklab, var(--color-papel-50) calc(var(--p) * 100%), var(--color-papel-200))",
            } as CSSProperties
          }
        >
          {/* El planeta y las láminas en órbita. El centro del planeta queda
              debajo de la pantalla; todo gira alrededor de ese punto. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 size-0"
            style={{ top: "calc(var(--horizonte) + var(--R))" }}
          >
            {/* Resplandor del amanecer detrás del borde. */}
            <div
              className="absolute rounded-full"
              style={{
                width: "calc(var(--R) * 2 + 9rem)",
                height: "calc(var(--R) * 2 + 9rem)",
                left: "calc(var(--R) * -1 - 4.5rem)",
                top: "calc(var(--R) * -1 - 4.5rem)",
                background:
                  "radial-gradient(circle closest-side, rgb(245 217 10 / 0.32) calc(100% - 4.5rem), rgb(245 217 10 / 0.08) calc(100% - 2.5rem), transparent)",
              }}
            />
            <div
              ref={discoRef}
              className="absolute rounded-full"
              style={{
                width: "calc(var(--R) * 2)",
                height: "calc(var(--R) * 2)",
                left: "calc(var(--R) * -1)",
                top: "calc(var(--R) * -1)",
                transform: "rotate(calc(var(--f) * var(--paso) * -1))",
                backgroundColor:
                  "color-mix(in oklab, var(--color-tinta-900) calc(var(--p) * 100%), #3b2d1b)",
                boxShadow: "0 0 0 1px rgb(245 217 10 / 0.45)",
              }}
            >
              {/* Luz arriba y borde oscurecido: que se lea como una esfera. */}
              <span
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle closest-side, transparent 72%, rgb(0 0 0 / 0.28) 100%), radial-gradient(ellipse 45% 25% at 50% 0%, rgb(255 255 255 / 0.12), transparent)",
                }}
              />
              {/* Meridianos: rayos que salen del centro. Son lo que deja ver
                  que el planeta gira. */}
              <span
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "repeating-conic-gradient(rgb(255 255 255 / 0.07) 0deg 0.25deg, transparent 0.25deg 6deg)",
                  maskImage:
                    "radial-gradient(circle closest-side, transparent 35%, black 92%)",
                }}
              />
              {/* Paralelos: anillos concéntricos. */}
              <span
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "repeating-radial-gradient(circle closest-side, transparent 0 2.4rem, rgb(255 255 255 / 0.05) 2.4rem calc(2.4rem + 1px))",
                }}
              />
              {/* Muescas finas en el borde, como un dial. */}
              <span
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    "repeating-conic-gradient(rgb(255 255 255 / 0.4) 0deg 0.12deg, transparent 0.12deg 1.2deg)",
                  maskImage:
                    "radial-gradient(circle closest-side, transparent calc(100% - 0.55rem), black calc(100% - 0.5rem))",
                }}
              />
              <span
                className="absolute inset-[1.9rem] rounded-full border border-white/10 lg:inset-[2.4rem]"
              />
              {/* Los años, grabados en el borde. */}
              {HITOS.map((hito, i) => (
                <div
                  key={hito.anio}
                  className="absolute top-1/2 left-1/2 size-0"
                  style={
                    {
                      "--i": i,
                      transform: "rotate(calc(var(--i) * var(--paso)))",
                    } as CSSProperties
                  }
                >
                  <span
                    className={cn(
                      "absolute left-0 size-1.5 -translate-x-1/2 rounded-full transition-colors duration-500",
                      i === actual ? "bg-acento-400" : "bg-white/50",
                    )}
                    style={{ top: "calc(var(--R) * -1 + 0.75rem)" }}
                  />
                  <span
                    className={cn(
                      "absolute left-0 -translate-x-1/2 text-[0.68rem] font-semibold tracking-[0.25em] tabular-nums transition-colors duration-500 lg:text-xs",
                      i === actual ? "text-acento-400" : "text-white/35",
                    )}
                    style={{ top: "calc(var(--R) * -1 + 1.15rem)" }}
                  >
                    {hito.anio}
                  </span>
                </div>
              ))}
            </div>

            {/* Láminas en órbita: cada una parada sobre el borde, en su
                ángulo; se achican y se apagan al alejarse del centro. */}
            {HITOS.map((hito, i) => (
              <div
                key={hito.anio}
                className="absolute top-0 left-0"
                style={
                  {
                    "--i": i,
                    transform:
                      "rotate(calc((var(--i) - var(--f)) * var(--paso)))",
                    opacity: `clamp(0, calc(var(--alcance) - ${valorAbsoluto}), 1)`,
                  } as CSSProperties
                }
              >
                <div
                  ref={(nodo) => {
                    tarjetasRef.current[i] = nodo;
                    if (i === 0) tarjetaRef.current = nodo;
                  }}
                  className="absolute origin-bottom"
                  style={{
                    width: "var(--w)",
                    left: "calc(var(--w) / -2)",
                    bottom: "calc(var(--R) + 0.3rem)",
                    transform: `scale(calc(1 - min(0.18, ${valorAbsoluto} * 0.1)))`,
                  }}
                >
                  <Tarjeta hito={hito} indice={i} activa={i === actual} />
                </div>
              </div>
            ))}

            {/* El fiel: marca el centro del dial. */}
            <span
              className="absolute left-0 size-2.5 -translate-x-1/2 rounded-full bg-acento-400 shadow-[0_0_14px_3px_rgb(245_217_10/0.6)]"
              style={{ top: "calc(var(--R) * -1 - 0.3rem)" }}
            />
          </div>

          {/* Lo que queda arriba del horizonte es de las láminas. */}
          <div className="shrink-0" style={{ height: "var(--horizonte)" }} />

          {/* El relato del hito actual, sobre la superficie del planeta. */}
          <div className="relative z-10 grid flex-1 content-start px-6 pt-[3.4rem] sm:px-8 lg:pt-[4.25rem]">
            {HITOS.map((hito, i) => (
              <Relato key={hito.anio} hito={hito} visible={i === actual} />
            ))}
          </div>

          {/* Controles. En escritorio van a la esquina, para no robarle
              alto al relato en pantallas bajas. */}
          <div className="relative z-30 mx-auto flex w-full max-w-sm items-center justify-between gap-4 px-6 pt-5 pb-7 lg:absolute lg:right-10 lg:bottom-8 lg:w-auto lg:gap-6 lg:p-0">
            <BotonGiro
              direccion="anterior"
              deshabilitado={actual === 0}
              onClick={() => ir(actual - 1)}
            />
            <div className="relative flex flex-col items-center gap-1.5">
              <span className="text-xs font-semibold tracking-[0.25em] text-papel-100/70 tabular-nums">
                {String(actual + 1).padStart(2, "0")}{" "}
                <span className="text-papel-100/35">/ {total}</span>
              </span>
              <span className="relative h-px w-20 bg-white/15">
                <span
                  className="absolute inset-0 origin-left bg-acento-400"
                  style={{ transform: "scaleX(var(--p))" }}
                />
              </span>
              {/* Pista para deslizar, sólo en celular y hasta el primer gesto. */}
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-full mt-2 flex items-center gap-1.5 text-[0.6rem] font-semibold tracking-[0.2em] whitespace-nowrap text-acento-400 uppercase transition-opacity duration-500 lg:hidden",
                  deslizo && "opacity-0",
                )}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-3.5 animate-[deslizar_2.2s_ease-in-out_infinite]"
                >
                  <path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5A5.5 5.5 0 0 1 12.5 20h-1a5.5 5.5 0 0 1-4.4-2.2L4.6 14.4a1.5 1.5 0 0 1 2.3-1.9L9 14.5" />
                </svg>
                Deslizá
              </span>
            </div>
            <BotonGiro
              direccion="siguiente"
              deshabilitado={actual === total - 1}
              onClick={() => ir(actual + 1)}
            />
          </div>

          {/* Celular: el carril invisible que recibe el deslizamiento. Sólo
              se mueve a los costados; el gesto vertical sigue de largo y
              hace scroll en la página. */}
          <div
            ref={carrilRef}
            tabIndex={0}
            role="group"
            aria-label="Historia del mercado: deslizá a los costados para viajar en el tiempo"
            className="absolute inset-0 z-20 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden"
          >
            {HITOS.map((hito) => (
              <div key={hito.anio} className="h-full w-full shrink-0 snap-center" />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function BotonGiro({
  direccion,
  deshabilitado,
  onClick,
}: {
  direccion: "anterior" | "siguiente";
  deshabilitado: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={deshabilitado}
      aria-label={direccion === "anterior" ? "Hito anterior" : "Hito siguiente"}
      className="grid size-11 place-items-center rounded-full border border-white/25 text-papel-50 transition-[background-color,border-color,opacity] duration-300 hover:border-acento-400 hover:bg-acento-400 hover:text-tinta-900 disabled:pointer-events-none disabled:opacity-30"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={cn("size-4", direccion === "anterior" && "rotate-180")}
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </button>
  );
}
