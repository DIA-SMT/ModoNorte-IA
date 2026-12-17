"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import {
  dentroDeOtraApp,
  instalaConBoton,
  iphoneSoloConSafari,
  navegadorDe,
  plataformaDe,
  type Navegador,
  type Plataforma,
} from "@/lib/instalacion";

/*
  Instalar una app del sitio en la pantalla de inicio del celular, lo más
  fácil posible. Hay dos: «Tucus», la billetera del vecino (`/mis-tucus`), y
  «Mi local», la del comerciante (`/negocios/panel`). Cada una tiene su
  manifiesto, su ícono y sus textos (`APPS`); el marco de cada una dice cuál es.

  · `AlertaDeInstalacion`: una hoja que sube desde abajo al abrir la app en el
    celular. «Instalar» instala (o muestra cómo); la cruz la cierra hasta la
    próxima visita; «Ignorar» la cierra para siempre en ese celular.
  · `InstalarApp`: la tarjeta del perfil, con el botón «Instalar» siempre a
    mano, aunque la alerta se haya ignorado.

  Android y Chrome avisan que la página se puede instalar con el evento
  `beforeinstallprompt`. Llega una sola vez, al cargar, y no siempre (Chrome
  lo decide según cuánto se usó la página): lo guarda `CapturaDeInstalacion`,
  montada en el marco de la app. Si no llegó, o en el iPhone, donde Apple no
  deja instalar desde la página, «Instalar» muestra los pasos a mano, con los
  botones del navegador que se esté usando. Como el aviso puede llegar antes
  de que cargue la app, `CAPTURA_TEMPRANA_DE_INSTALACION` lo guarda desde el
  HTML. En Android con un navegador que lo da, la alerta espera al aviso: así
  «Instalar» instala de una, sin pasos.
  Abierta ya como app (`display-mode: standalone`), no se ofrece nada.
*/

export type AppInstalable = "tucus" | "local";

interface DatosDeLaApp {
  nombre: string;
  icono: string;
  /** Las claves de «Ignorar» y de «cerrada en esta visita»: cada app las suyas. */
  prefijo: string;
  /** Dónde sí sube la alerta. */
  conAlerta: (ruta: string) => boolean;
  ventajas: readonly string[];
}

const APPS: Record<AppInstalable, DatosDeLaApp> = {
  tucus: {
    nombre: "Tucus",
    icono: "/tucus/icono-192.png",
    prefijo: "tucus",
    // Ni en las pantallas de una sola cosa (la cámara, la espera en la caja)
    // ni en el perfil, que ya tiene el botón.
    conAlerta: (ruta) =>
      !["/mis-tucus/escanear", "/mis-tucus/caja/", "/mis-tucus/perfil"].some((r) => ruta.startsWith(r)),
    ventajas: [
      "Escaneás el QR de la caja más rápido",
      "Ves tus Tucus de cada local al instante",
      "No ocupa lugar: no se baja de ninguna tienda",
    ],
  },
  local: {
    nombre: "Mi local",
    icono: "/tucus/local-192.png",
    prefijo: "local",
    // Sólo al entrar: en la caja o en un canje, con un cliente enfrente, estorba.
    conAlerta: (ruta) => ruta === "/negocios/panel",
    ventajas: [
      "Cargás Tucus y canjeás cupones desde el mostrador",
      "Mostrás el QR de la caja con un toque",
      "No ocupa lugar: no se baja de ninguna tienda",
    ],
  },
};

interface EventoDeInstalacion extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let pendiente: EventoDeInstalacion | null = null;
let instaladaRecien = false;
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

type VentanaConCaptura = Window & { __instalacionPendiente?: EventoDeInstalacion | null };

/** Guarda el aviso de «se puede instalar» del navegador. Va una vez, en el marco de la app. */
export function CapturaDeInstalacion() {
  useEffect(() => {
    // El que llegó antes de que cargara esto, guardado por el script del marco.
    const temprano = (window as VentanaConCaptura).__instalacionPendiente;
    if (temprano && !pendiente) {
      pendiente = temprano;
      avisar();
    }
    function alAvisar(evento: Event) {
      evento.preventDefault();
      pendiente = evento as EventoDeInstalacion;
      avisar();
    }
    function alInstalar() {
      pendiente = null;
      instaladaRecien = true;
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

interface Entorno {
  plataforma: Plataforma;
  navegador: Navegador;
  /** Un iPhone viejo, donde sólo Safari agrega a inicio. */
  soloSafari: boolean;
  instalada: boolean;
  otraApp: boolean;
}

/** Dónde se abrió la app y si el navegador ofrece instalarla. `entorno` es `null` hasta saberlo. */
function useInstalacion() {
  const evento = useSyncExternalStore(suscribir, () => pendiente, () => null);
  const recien = useSyncExternalStore(suscribir, () => instaladaRecien, () => false);
  const [entorno, setEntorno] = useState<Entorno | null>(null);

  useEffect(() => {
    const comoApp =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setEntorno({
      plataforma: plataformaDe({
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        maxTouchPoints: navigator.maxTouchPoints,
      }),
      instalada: comoApp,
      navegador: navegadorDe(navigator.userAgent),
      soloSafari: iphoneSoloConSafari(navigator.userAgent),
      otraApp: dentroDeOtraApp(navigator.userAgent),
    });
  }, []);

  /** Abre el diálogo del navegador. `false` si no lo hay: entonces van los pasos a mano. */
  async function instalar(): Promise<boolean> {
    if (!pendiente) return false;
    const actual = pendiente;
    await actual.prompt();
    const { outcome } = await actual.userChoice;
    // Sirve una sola vez.
    pendiente = null;
    (window as VentanaConCaptura).__instalacionPendiente = null;
    if (outcome === "accepted") instaladaRecien = true;
    avisar();
    return true;
  }

  return {
    entorno: entorno && { ...entorno, instalada: entorno.instalada || recien },
    puedeConBoton: evento !== null,
    instalar,
  };
}

// --------------------------------------------------------------------------
// Los pasos a mano, con los mismos íconos que ve la persona en su navegador.
// --------------------------------------------------------------------------

function Trazo({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline size-5 align-[-4px]">
      {children}
    </svg>
  );
}

const ICONO_COMPARTIR = (
  <Trazo>
    <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </Trazo>
);
const ICONO_AGREGAR = (
  <Trazo>
    <rect x="4" y="4" width="16" height="16" rx="3" />
    <path d="M12 8.5v7M8.5 12h7" />
  </Trazo>
);
const ICONO_MENU = (
  <Trazo>
    <circle cx="12" cy="5" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="19" r="1.2" fill="currentColor" />
  </Trazo>
);

function Paso({ numero, children }: { numero: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-[#145ACB] text-sm font-bold text-white">
        {numero}
      </span>
      <span className="pt-0.5 leading-relaxed">{children}</span>
    </li>
  );
}

const ICONO_MENU_HORIZONTAL = (
  <Trazo>
    <circle cx="5" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="19" cy="12" r="1.2" fill="currentColor" />
  </Trazo>
);
const ICONO_MENU_LINEAS = (
  <Trazo>
    <path d="M5 7h14M5 12h14M5 17h14" />
  </Trazo>
);

/** El primer paso en el iPhone: dónde está «Compartir» en cada navegador. */
function abrirCompartirEnIphone(navegador: Navegador): ReactNode {
  switch (navegador) {
    case "safari":
      return (
        <>
          Tocá <strong>Compartir</strong> {ICONO_COMPARTIR} en la barra de Safari: abajo en el
          iPhone, arriba en el iPad.
        </>
      );
    case "chrome":
      return (
        <>
          Tocá <strong>Compartir</strong> {ICONO_COMPARTIR} arriba, junto a la dirección de la
          página. Si no lo ves, está en el menú {ICONO_MENU_HORIZONTAL}.
        </>
      );
    case "edge":
      return (
        <>
          Tocá el menú {ICONO_MENU_HORIZONTAL} de abajo y elegí <strong>Compartir</strong>{" "}
          {ICONO_COMPARTIR}.
        </>
      );
    case "firefox":
      return (
        <>
          Tocá el menú {ICONO_MENU_LINEAS} de abajo a la derecha y elegí <strong>Compartir</strong>{" "}
          {ICONO_COMPARTIR}.
        </>
      );
    default:
      return (
        <>
          Buscá <strong>Compartir</strong> {ICONO_COMPARTIR} en la barra o en el menú de tu
          navegador.
        </>
      );
  }
}

/** Los pasos en Android, con el menú de cada navegador. */
function pasosEnAndroid(navegador: Navegador, nombre: string): ReactNode[] {
  const fin = (
    <>
      Confirmá con <strong>Instalar</strong> o <strong>Agregar</strong>. {nombre} queda en tu
      pantalla de inicio.
    </>
  );
  switch (navegador) {
    case "samsung":
      return [
        <>Tocá el menú {ICONO_MENU_LINEAS} de abajo a la derecha.</>,
        <>
          Elegí <strong>Agregar página a</strong> (o <strong>Añadir página a</strong>) y después{" "}
          <strong>Pantalla de inicio</strong>.
        </>,
        fin,
      ];
    case "edge":
      return [
        <>Tocá el menú {ICONO_MENU_HORIZONTAL} de abajo.</>,
        <>
          Elegí <strong>Agregar al teléfono</strong> o <strong>Instalar aplicación</strong>.
        </>,
        fin,
      ];
    case "firefox":
      return [
        <>Tocá el menú {ICONO_MENU} de Firefox.</>,
        <>
          Elegí <strong>Instalar</strong> o <strong>Agregar a la pantalla de inicio</strong>.
        </>,
        fin,
      ];
    case "chrome":
    case "opera":
      return [
        <>Tocá el menú {ICONO_MENU} arriba a la derecha.</>,
        <>
          Elegí <strong>Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.
        </>,
        fin,
      ];
    default:
      return [
        <>Abrí el menú de tu navegador.</>,
        <>
          Buscá <strong>Instalar</strong> o <strong>Agregar a la pantalla de inicio</strong>.
        </>,
        fin,
      ];
  }
}

/** Cómo instalarla a mano, según el celular y el navegador. */
export function PasosParaInstalar({ entorno, nombre = "Tucus" }: { entorno: Entorno; nombre?: string }) {
  const lista = (pasos: ReactNode[]) => (
    <ol className="space-y-3 text-sm text-[#102641]">
      {pasos.map((paso, i) => (
        <Paso key={i} numero={i + 1}>
          {paso}
        </Paso>
      ))}
    </ol>
  );

  if (entorno.otraApp) {
    return lista([
      <>
        Esta página está abierta dentro de otra app, y desde ahí no se puede instalar. Tocá el
        menú {ICONO_MENU} o {ICONO_COMPARTIR} de arriba.
      </>,
      <>
        Elegí <strong>Abrir en el navegador</strong>
        {entorno.plataforma === "iphone" ? " (Safari)" : " (Chrome)"} y tocá Instalar de nuevo.
      </>,
    ]);
  }
  if (entorno.plataforma === "iphone") {
    if (entorno.soloSafari && entorno.navegador !== "safari") {
      return lista([
        <>Con esta versión del iPhone, sólo se puede instalar desde Safari.</>,
        <>
          Copiá la dirección de esta página, abrila en <strong>Safari</strong> y tocá Instalar de
          nuevo.
        </>,
      ]);
    }
    return lista([
      abrirCompartirEnIphone(entorno.navegador),
      <>
        Bajá en la lista y elegí <strong>Agregar a inicio</strong> {ICONO_AGREGAR}. Si no está,
        tocá <strong>Más</strong> o <strong>Editar acciones</strong>.
      </>,
      <>
        Tocá <strong>Agregar</strong>. {nombre} queda en tu pantalla de inicio.
      </>,
    ]);
  }
  return lista(pasosEnAndroid(entorno.navegador, nombre));
}

// --------------------------------------------------------------------------
// La tarjeta del perfil.
// --------------------------------------------------------------------------

function IconoCelular() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-7 shrink-0">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M12 7.5v6M9.5 11l2.5 2.5 2.5-2.5M10.5 18.5h3" />
    </svg>
  );
}

/** El botón «Instalar» del perfil, siempre a mano. */
export function InstalarApp({ app = "tucus" }: { app?: AppInstalable }) {
  const { nombre } = APPS[app];
  const { entorno, puedeConBoton, instalar } = useInstalacion();
  const [conPasos, setConPasos] = useState(false);

  if (!entorno) return <div className="h-40 rounded-[22px] bg-[#145ACB]/10" aria-hidden="true" />;

  if (entorno.instalada) {
    return (
      <section className="flex items-start gap-3 rounded-[22px] bg-[#EAF7F3] p-5 text-[#087350]">
        <IconoCelular />
        <div>
          <h2 className="text-lg font-bold">Ya tenés la app {nombre === "Tucus" ? "de Tucus" : nombre}</h2>
          <p className="mt-1 text-sm">La abrís desde el ícono de tu pantalla de inicio.</p>
        </div>
      </section>
    );
  }

  const esCelular = entorno.plataforma !== "computadora";

  return (
    <section className="rounded-[22px] bg-[#145ACB] p-5 text-white">
      <div className="flex items-start gap-3">
        <IconoCelular />
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Instalá {nombre} en tu celular</h2>
          <p className="mt-1 text-sm text-white/85">
            {esCelular || puedeConBoton
              ? "Queda con su ícono en la pantalla de inicio y se abre como una app, con un toque."
              : "Abrí esta página en el navegador de tu celular (Chrome en Android, Safari en iPhone) y tocá Instalar."}
          </p>
        </div>
      </div>
      {(esCelular || puedeConBoton) && (
        <button
          type="button"
          onClick={async () => {
            if (!(await instalar())) setConPasos(true);
          }}
          className="mt-4 h-12 w-full rounded-2xl bg-white font-semibold text-[#145ACB] transition-transform active:scale-[0.98]"
        >
          Instalar
        </button>
      )}
      {conPasos && !puedeConBoton && (
        <div className="mt-4 rounded-2xl bg-white p-4" role="region" aria-label="Cómo instalarla">
          <PasosParaInstalar entorno={entorno} nombre={nombre} />
        </div>
      )}
    </section>
  );
}

// --------------------------------------------------------------------------
// La alerta que sube desde abajo.
// --------------------------------------------------------------------------

const DEMORA = 1200;

function leer(almacen: () => Storage, clave: string): boolean {
  try {
    return almacen().getItem(clave) === "1";
  } catch {
    return false;
  }
}

function guardar(almacen: () => Storage, clave: string) {
  try {
    almacen().setItem(clave, "1");
  } catch {
    // Sin almacenamiento: se cierra igual, hasta que se recargue.
  }
}

/**
 * La invitación a instalar, en el celular. Vuelve en cada visita hasta que
 * se instale o se toque «Ignorar».
 */
export function AlertaDeInstalacion({ app = "tucus" }: { app?: AppInstalable }) {
  const { nombre, icono, prefijo, conAlerta, ventajas } = APPS[app];
  const IGNORADA = `${prefijo}-instalar-ignorada`;
  const CERRADA_EN_ESTA_VISITA = `${prefijo}-instalar-cerrada`;
  const ruta = usePathname();
  const { entorno, puedeConBoton, instalar } = useInstalacion();
  const [visible, setVisible] = useState(false);
  const [conPasos, setConPasos] = useState(false);
  const titulo = useId();
  const hoja = useRef<HTMLDivElement>(null);

  const corresponde =
    entorno !== null &&
    !entorno.instalada &&
    entorno.plataforma !== "computadora" &&
    // En Android, con un navegador que avisa, se espera al aviso: entonces
    // «Instalar» instala de una. (Chrome lo da cuando la página ya se usó un
    // poco: unos segundos y algún toque.)
    (!instalaConBoton(entorno.plataforma, entorno.navegador) || puedeConBoton) &&
    conAlerta(ruta);

  /** La cruz, el velo o Escape: vuelve en la próxima visita. */
  function cerrar() {
    guardar(() => sessionStorage, CERRADA_EN_ESTA_VISITA);
    setVisible(false);
  }

  /** «Ignorar»: no vuelve más en este celular. El botón del perfil sigue. */
  function ignorar() {
    guardar(() => localStorage, IGNORADA);
    setVisible(false);
  }

  useEffect(() => {
    if (!corresponde) {
      setVisible(false);
      return;
    }
    if (leer(() => localStorage, IGNORADA) || leer(() => sessionStorage, CERRADA_EN_ESTA_VISITA)) return;
    const reloj = setTimeout(() => setVisible(true), DEMORA);
    return () => clearTimeout(reloj);
  }, [corresponde, IGNORADA, CERRADA_EN_ESTA_VISITA]);

  useEffect(() => {
    if (!visible) return;
    hoja.current?.focus();
    function alTeclear(evento: KeyboardEvent) {
      if (evento.key !== "Escape") return;
      guardar(() => sessionStorage, CERRADA_EN_ESTA_VISITA);
      setVisible(false);
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [visible, CERRADA_EN_ESTA_VISITA]);

  if (!visible || !entorno) return null;
  // Si el aviso del navegador llegó mientras se leían los pasos, «Instalar» vuelve: ahora instala de una.
  const mostrarPasos = conPasos && !puedeConBoton;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:hidden">
      <button
        type="button"
        aria-label="Cerrar"
        tabIndex={-1}
        onClick={cerrar}
        className="absolute inset-0 animate-[velo-aparece_200ms_ease-out] motion-reduce:animate-none bg-[#081325]/50"
      />
      <div
        ref={hoja}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titulo}
        tabIndex={-1}
        className="relative w-full max-w-md animate-[hoja-sube_280ms_cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:animate-none rounded-t-[28px] bg-white px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none"
      >
        <span aria-hidden="true" className="mx-auto block h-1.5 w-10 rounded-full bg-slate-200" />
        <button
          type="button"
          onClick={cerrar}
          aria-label="Cerrar por ahora"
          className="absolute top-3 right-3 grid size-11 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" className="size-5">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>

        <div className="mt-4 flex items-center gap-4">
          <Image src={icono} alt="" width={64} height={64} className="size-16 shrink-0 rounded-2xl shadow-[0_8px_20px_-10px_rgb(20_90_203/0.7)]" />
          <div className="min-w-0 pr-8">
            <h2 id={titulo} className="text-xl leading-tight font-bold text-[#102641]">
              Instalá {nombre} en tu celular
            </h2>
            <p className="mt-1 text-sm leading-snug text-slate-600">
              Queda en tu pantalla de inicio y la abrís con un toque, como cualquier app.
            </p>
          </div>
        </div>

        {mostrarPasos ? (
          <div className="mt-5 rounded-2xl bg-[#F3F5F9] p-4">
            <PasosParaInstalar entorno={entorno} nombre={nombre} />
          </div>
        ) : (
          <ul className="mt-5 space-y-2 text-sm text-[#102641]">
            {ventajas.map((ventaja) => (
              <li key={ventaja} className="flex items-center gap-2">
                <span aria-hidden="true" className="text-[#087350]">✓</span> {ventaja}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 space-y-2">
          {mostrarPasos ? (
            <button
              type="button"
              onClick={cerrar}
              className="h-12 w-full rounded-2xl bg-[#145ACB] font-semibold text-white transition-transform active:scale-[0.98]"
            >
              Entendido
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                if (await instalar()) setVisible(false);
                else setConPasos(true);
              }}
              className="h-12 w-full rounded-2xl bg-[#145ACB] font-semibold text-white transition-transform active:scale-[0.98]"
            >
              Instalar
            </button>
          )}
          <button
            type="button"
            onClick={ignorar}
            className="h-12 w-full rounded-2xl font-semibold text-slate-500 transition-colors hover:bg-slate-50"
          >
            Ignorar
          </button>
        </div>
      </div>
    </div>
  );
}
