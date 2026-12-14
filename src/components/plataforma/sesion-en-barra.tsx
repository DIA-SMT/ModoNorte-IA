import Link from "next/link";

import { cerrarSesion } from "@/actions/auth";
import {
  destinoSegunRol,
  RUTA_CAMBIO_DE_CLAVE,
  RUTA_INGRESO,
} from "@/lib/destinos";
import type { SesionApp } from "@/lib/session";

interface Props {
  /** Lo que devolvió `obtenerSesion()` en la página (o `leerSesion()`, en
   *  el cambio de clave). */
  sesion: SesionApp | null;
  /** La ruta actual, con sus filtros: a donde volver después de ingresar. */
  volverA: string;
}

const ENLACE =
  "rounded-full px-3 py-2 font-medium whitespace-nowrap transition-colors duration-300";

const MIS_CUPONES = { href: "/mis-cupones", texto: "Mis cupones" } as const;
const MIS_TUCUS = { href: "/mis-tucus", texto: "Mis Tucus" } as const;

/**
 * A dónde van los enlaces «a lo tuyo» de cada quien.
 *
 *  · El vecino, a sus cupones: `destinoSegunRol` le da `/beneficios`, que es
 *    donde ya está.
 *  · El comerciante, a sus cupones **y** a su panel. Tener un local no le
 *    saca lo de vecino: puede pedir cupones en los locales de los demás, y
 *    sin este enlace no tendría cómo volver a un código que pidió.
 *  · La administración, sólo a su panel: no pide ni canjea cupones.
 */
function zonasDe(sesion: SesionApp): Array<{ href: string; texto: string }> {
  switch (sesion.rol) {
    case "VECINO":
      return [MIS_TUCUS, MIS_CUPONES];
    case "COMERCIANTE":
      return [
        MIS_TUCUS,
        MIS_CUPONES,
        { href: destinoSegunRol(sesion.rol), texto: "Mi local" },
      ];
    case "ADMIN":
      return [{ href: destinoSegunRol(sesion.rol), texto: "Administración" }];
  }
}

/**
 * El lado derecho de la barra de secciones: «Ingresar», o quién está y cómo
 * salir.
 *
 * No lee la sesión: la recibe. Lo montan sólo las páginas que ya son dinámicas
 * (`/beneficios`, `/locales` y sus detalles), que la leen una vez y la pasan
 * acá y a donde más la necesiten. Ver la nota en `CascaronPlataforma`.
 *
 * «Mi cuenta» lleva al cambio de contraseña y aparece sólo para quien tiene
 * una: a una cuenta de CiDiTuc no se le ofrece cambiar una clave que no
 * existe. Va apagado, como «Salir»: es de uso raro y no tiene que competir
 * con los enlaces a lo de cada día.
 *
 * Con la clave temporal sin cambiar (pasa sólo en `/cuenta/clave`) no se
 * muestra ningún enlace: todos devolverían a esa misma pantalla. Queda
 * «Salir».
 *
 * Con una cuenta de demostración va primero una marca bien visible,
 * «Demostración», en todos los anchos: quien mira la pantalla —o una captura
 * de ella— tiene que saber que eso no es la cuenta de una persona ni una
 * decisión de la Municipalidad. Sale de `sesion.esDemo`, que calcula el
 * servidor; este componente no conoce los correos de esas cuentas.
 *
 * «Salir» es un formulario con una Server Action y no un enlace: cerrar sesión
 * cambia estado, y un GET que cambia estado lo dispara cualquier página ajena
 * con una imagen. Anda sin JavaScript.
 */
export function SesionEnBarra({ sesion, volverA }: Props) {
  if (!sesion) {
    return (
      <Link
        href={`${RUTA_INGRESO}?volverA=${encodeURIComponent(volverA)}`}
        className={`${ENLACE} bg-tinta-900 px-4 text-white hover:bg-municipal-500`}
      >
        Ingresar
      </Link>
    );
  }

  const zonas = sesion.claveTemporal ? [] : zonasDe(sesion);
  // «María Laura Pérez» → «María». Si el nombre viniera vacío, no se saluda.
  const nombreDePila = sesion.nombre.trim().split(/\s+/)[0];

  return (
    <>
      {sesion.esDemo && (
        <span className="rounded-full bg-acento-400 px-3 py-1 text-xs font-semibold tracking-wide whitespace-nowrap text-tinta-900 uppercase">
          Demostración
        </span>
      )}
      {nombreDePila && (
        <span className="hidden max-w-[10rem] truncate text-slate-500 md:inline">
          Hola, <span className="font-medium text-tinta-900">{nombreDePila}</span>
        </span>
      )}
      {zonas.map((zona) => (
        <Link
          key={zona.href}
          href={zona.href}
          className={`${ENLACE} text-municipal-600 hover:bg-municipal-50 hover:text-municipal-700`}
        >
          {zona.texto}
        </Link>
      ))}
      {sesion.tieneClave && !sesion.claveTemporal && (
        <Link
          href={RUTA_CAMBIO_DE_CLAVE}
          className={`${ENLACE} text-slate-500 hover:bg-tinta-900/5 hover:text-tinta-900`}
        >
          Mi cuenta
        </Link>
      )}
      <form action={cerrarSesion}>
        <button
          type="submit"
          className={`${ENLACE} cursor-pointer text-slate-500 hover:bg-tinta-900/5 hover:text-tinta-900`}
        >
          Salir
        </button>
      </form>
    </>
  );
}
