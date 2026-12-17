import type { EstadoComercio, EstadoCupon } from "@prisma/client";

import {
  estadoPublicoDelCupon,
  type CuponParaEstado,
  type EstadoPublicoCupon,
} from "@/lib/cupones";
import type { TonoBadge } from "@/lib/etiquetas";
import { textoDesde } from "@/lib/fechas";

/**
 * «Qué ve hoy el público» de un cupón, dicho para su dueño.
 *
 * El estado del cupón (borrador, publicado…) es lo que el comerciante eligió;
 * esto es la consecuencia: si un vecino lo encuentra o no en este momento. No
 * siempre coinciden —un cupón publicado puede estar vencido o agotado—, y esa
 * diferencia es justo lo que el panel tiene que dejar a la vista.
 *
 * La decisión es de `estadoPublicoDelCupon` (src/lib/cupones.ts), la misma
 * regla que usan las páginas públicas: acá sólo se le pone el texto.
 */
export interface Visibilidad {
  estado: EstadoPublicoCupon;
  /** `true` sólo cuando un vecino lo puede pedir ahora. */
  aLaVista: boolean;
  tono: TonoBadge;
  /** En pocas palabras, para una lista. */
  corto: string;
  /** La explicación entera, para el detalle. */
  largo: string;
}

export function visibilidadDelCupon(
  cupon: CuponParaEstado & { estado: EstadoCupon; tucusPorCanje?: number | null },
  estadoDelComercio: EstadoComercio,
  ahora: Date,
): Visibilidad {
  const estado = estadoPublicoDelCupon(
    { ...cupon, estadoDelComercio },
    ahora,
  );

  switch (estado) {
    case "vigente":
      return {
        estado,
        aLaVista: true,
        tono: "verde",
        corto: "A la vista",
        // Los de Tucus no están en el sitio: los ve en la billetera quien
        // ya tiene Tucus del local.
        largo:
          cupon.tucusPorCanje != null
            ? "Está a la vista de tus clientes: lo ven en su billetera los que tienen Tucus de tu local."
            : "Está a la vista: aparece en Beneficios y en la página de tu local.",
      };
    case "todavia-no":
      return {
        estado,
        aLaVista: false,
        tono: "celeste",
        corto: "Todavía no empezó",
        largo: `Todavía no aparece en la lista: empieza ${textoDesde(cupon.vigenteDesde, ahora).replace(/^D/, "d")}. Quien tenga el enlace lo ve con ese aviso.`,
      };
    case "vencido":
      return {
        estado,
        aLaVista: false,
        tono: "rojo",
        corto: "Vencido",
        largo:
          "Terminó su vigencia: ya no aparece en la lista y quien tenga el enlace lo ve como vencido. Podés extender la fecha o finalizarlo.",
      };
    case "agotado":
      return {
        estado,
        aLaVista: false,
        tono: "amarillo",
        corto: "Cupo agotado",
        largo:
          "Se canjearon todos los cupos: ya no aparece en la lista. Podés subir el cupo o finalizarlo.",
      };
    case "pausado":
      return {
        estado,
        aLaVista: false,
        tono: "amarillo",
        corto: "No se ve: en pausa",
        largo:
          "Está en pausa: no aparece en la lista, y quien tenga el enlace ve que no se puede pedir.",
      };
    case "no-publicado":
      break;
  }

  // Para el público no existe. Por qué, depende de quién lo decidió.
  if (cupon.estado === "BORRADOR") {
    return {
      estado,
      aLaVista: false,
      tono: "neutro",
      corto: "No se ve: borrador",
      largo: "Es un borrador: sólo lo ves vos hasta que lo publiques.",
    };
  }
  if (cupon.estado === "FINALIZADO") {
    return {
      estado,
      aLaVista: false,
      tono: "neutro",
      corto: "No se ve: finalizado",
      largo: "Está finalizado: ya no lo ve nadie y no se puede volver a activar.",
    };
  }
  return {
    estado,
    aLaVista: false,
    tono: "amarillo",
    corto: "No se ve: local sin aprobar",
    largo:
      "No se muestra porque tu local no está aprobado. Va a verse cuando la Municipalidad apruebe el alta.",
  };
}
