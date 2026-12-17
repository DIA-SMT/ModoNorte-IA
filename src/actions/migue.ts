"use server";

import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import type { EstimadoDeMigue } from "@/lib/migue";
import { pedirEstimadoAMigue } from "@/lib/migue-ia";
import { contextoDeAccion, MENSAJE_SIN_PERMISO } from "@/lib/panel";
import { leerImporte } from "@/lib/tucus";
import { datosDelLocalParaMigue, reglaVigente } from "@/lib/tucus-datos";
import { LARGOS_CUPON } from "@/lib/validations/cupon";

/**
 * El comerciante le pide a Migue un precio para el cupón que está armando.
 *
 * Lee lo que hay en el formulario en ese momento, sin guardar nada: el cupón
 * puede no existir todavía. El precio lo escribe el comerciante; esto sólo
 * sugiere.
 */

export type EstadoDeMigue =
  | { estado: "inicial" }
  | { estado: "listo"; estimado: EstimadoDeMigue }
  | { estado: "error"; mensaje: string };

/** Cada consulta cuesta: diez cada diez minutos por cuenta alcanzan para probar. */
const superaTopeDeConsultas = crearLimiteDeRitmo({ ventanaMs: 10 * 60 * 1000, maximo: 10 });

function textoDe(datos: FormData, nombre: string, largo: number): string {
  const valor = datos.get(nombre);
  return typeof valor === "string" ? valor.trim().slice(0, largo) : "";
}

export async function consultarAMigue(
  _anterior: EstadoDeMigue,
  datos: FormData,
): Promise<EstadoDeMigue> {
  const contexto = await contextoDeAccion();
  if (!contexto) return { estado: "error", mensaje: MENSAJE_SIN_PERMISO };
  const { sesion, comercio } = contexto;

  const pedido = {
    titulo: textoDe(datos, "titulo", LARGOS_CUPON.titulo),
    detalle: textoDe(datos, "detalle", LARGOS_CUPON.detalle),
    sello: textoDe(datos, "sello", LARGOS_CUPON.sello),
    condiciones: textoDe(datos, "condiciones", LARGOS_CUPON.condiciones) || null,
    valorCentavos: null as number | null,
  };
  if (!pedido.titulo && !pedido.detalle) {
    return {
      estado: "error",
      mensaje: "Escribí primero el título o el detalle del cupón, así Migue sabe de qué se trata.",
    };
  }

  const valor = textoDe(datos, "valorEnPesos", 20);
  if (valor) {
    pedido.valorCentavos = leerImporte(valor);
    if (pedido.valorCentavos === null || pedido.valorCentavos === 0) {
      return { estado: "error", mensaje: "El valor en pesos no se entiende. Escribilo así: 12.500" };
    }
  }

  if (superaTopeDeConsultas(sesion.id)) {
    return {
      estado: "error",
      mensaje: "Le hiciste muchas consultas seguidas a Migue. Esperá unos minutos y volvé a probar.",
    };
  }

  const ahora = new Date();
  const [regla, local] = await Promise.all([
    reglaVigente(comercio.id),
    datosDelLocalParaMigue(comercio.id, ahora),
  ]);

  const respuesta = await pedirEstimadoAMigue(pedido, regla, local);
  if (respuesta.ok) return { estado: "listo", estimado: respuesta.estimado };
  return {
    estado: "error",
    mensaje:
      respuesta.motivo === "desconectado"
        ? "Migue todavía no está conectado. Mientras tanto, poné el precio que te parezca."
        : "Migue no pudo responder ahora. Probá de nuevo en un rato.",
  };
}
