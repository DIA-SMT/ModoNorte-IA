"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/*
  Instalar la app de Tucus en la pantalla de inicio del celular.

  · Android y las computadoras con Chrome o Edge avisan que la página se
    puede instalar con el evento `beforeinstallprompt`. Llega una sola vez, al
    cargar, así que lo guarda `CapturaDeInstalacion`, montada en el marco de
    la app, aunque la persona todavía no haya abierto el perfil.
  · En el iPhone no hay botón posible: Apple sólo deja hacerlo a mano, desde
    «Compartir → Agregar a inicio». Se muestran esos dos pasos.
  · Abierta ya como app (`display-mode: standalone`), no se ofrece nada.
*/

interface EventoDeInstalacion extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let pendiente: EventoDeInstalacion | null = null;
const avisos = new Set<() => void>();

function avisar() {
  for (const aviso of avisos) aviso();
}

function suscribir(aviso: () => void) {
  avisos.add(aviso);
  return () => {
    avisos.delete(aviso);
  };
}

/** Guarda el aviso de «se puede instalar» del navegador. Va una vez, en el marco de la app. */
export function CapturaDeInstalacion() {
  useEffect(() => {
    function alAvisar(evento: Event) {
      evento.preventDefault();
      pendiente = evento as EventoDeInstalacion;
      avisar();
    }
    function alInstalar() {
      pendiente = null;
      avisar();
    }
    window.addEventListener("beforeinstallprompt", alAvisar);
    window.addEventListener("appinstalled", alInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", alAvisar);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);
  return null;
}

type Caso = "cargando" | "instalada" | "boton" | "iphone" | "otro";

function useCaso(): { caso: Caso; instalar: () => Promise<void> } {
  const evento = useSyncExternalStore(suscribir, () => pendiente, () => null);
  const [entorno, setEntorno] = useState<"cargando" | "instalada" | "iphone" | "otro">("cargando");

  useEffect(() => {
    const comoApp =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setEntorno(comoApp ? "instalada" : iphone ? "iphone" : "otro");
  }, []);

  async function instalar() {
    if (!pendiente) return;
    const actual = pendiente;
    await actual.prompt();
    await actual.userChoice;
    pendiente = null;
    avisar();
  }

  const caso: Caso =
    entorno === "cargando" || entorno === "instalada" || entorno === "iphone"
      ? entorno
      : evento
        ? "boton"
        : "otro";
  return { caso, instalar };
}

function IconoCelular() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-7 shrink-0">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M12 7.5v6M9.5 11l2.5 2.5 2.5-2.5M10.5 18.5h3" />
    </svg>
  );
}

/** La tarjeta del perfil: el botón, los pasos del iPhone o qué hacer en la computadora. */
export function InstalarApp() {
  const { caso, instalar } = useCaso();
  if (caso === "cargando") return <div className="h-24 rounded-[22px] bg-[#145ACB]/10" aria-hidden="true" />;

  return (
    <section className="rounded-[22px] bg-[#145ACB] p-5 text-white">
      <div className="flex items-start gap-3">
        <IconoCelular />
        <div className="min-w-0">
          <h2 className="text-lg font-bold">
            {caso === "instalada" ? "Ya tenés la app de Tucus" : "Instalá Tucus en tu celular"}
          </h2>
          {caso === "instalada" && (
            <p className="mt-1 text-sm text-white/85">La abrís desde el ícono de tu pantalla de inicio.</p>
          )}
          {caso === "boton" && (
            <p className="mt-1 text-sm text-white/85">
              Queda con su ícono en la pantalla de inicio y se abre como una app.
            </p>
          )}
          {caso === "iphone" && (
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-white/90">
              <li>
                Tocá <strong>Compartir</strong> (el cuadrado con la flecha hacia arriba) en la barra de Safari.
              </li>
              <li>
                Elegí <strong>Agregar a inicio</strong>.
              </li>
            </ol>
          )}
          {caso === "otro" && (
            <p className="mt-1 text-sm text-white/85">
              Abrí esta página en el navegador de tu celular (Chrome en Android, Safari en iPhone) y
              agregala a la pantalla de inicio.
            </p>
          )}
        </div>
      </div>
      {caso === "boton" && (
        <button
          type="button"
          onClick={() => void instalar()}
          className="mt-4 h-12 w-full rounded-2xl bg-white font-semibold text-[#145ACB] transition-transform active:scale-[0.98]"
        >
          Instalar
        </button>
      )}
    </section>
  );
}

const CERRADO = "tucus-aviso-instalar-cerrado";

/** El aviso chico del inicio: sólo cuando se puede instalar y nadie lo cerró. */
export function AvisoDeInstalacion() {
  const { caso, instalar } = useCaso();
  const [cerrado, setCerrado] = useState(true);

  useEffect(() => {
    try {
      setCerrado(localStorage.getItem(CERRADO) === "1");
    } catch {
      setCerrado(false);
    }
  }, []);

  if (cerrado || (caso !== "boton" && caso !== "iphone")) return null;

  function cerrar() {
    setCerrado(true);
    try {
      localStorage.setItem(CERRADO, "1");
    } catch {
      // Igual se cierra en pantalla.
    }
  }

  return (
    <div className="mx-5 flex items-center gap-3 rounded-[18px] bg-white p-3 pl-4 lg:hidden shadow-[0_8px_20px_-14px_rgb(16_38_65/0.5)]">
      <span className="text-[#145ACB]">
        <IconoCelular />
      </span>
      <p className="min-w-0 flex-1 text-sm leading-snug text-[#102641]">
        <strong className="block">Tené Tucus a mano</strong>
        {caso === "iphone" ? "Compartir → Agregar a inicio" : "Instalala en tu celular"}
      </p>
      {caso === "boton" && (
        <button
          type="button"
          onClick={() => void instalar()}
          className="h-10 rounded-full bg-[#145ACB] px-4 text-sm font-semibold text-white"
        >
          Instalar
        </button>
      )}
      <button
        type="button"
        onClick={cerrar}
        aria-label="Cerrar el aviso"
        className="grid size-10 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" className="size-5">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}
