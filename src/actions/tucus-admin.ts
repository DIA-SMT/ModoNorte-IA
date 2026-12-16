"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { MOTIVO_MAXIMO, MOTIVO_MINIMO } from "@/lib/admin-reglas";
import { esControlDeFlujoDeNext } from "@/lib/errores";
import {
  camposDeTexto,
  estadoDeError,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { requerirAdmin } from "@/lib/session";
import {
  cambiarBloqueoDeVisitas,
  cambiarCongelamiento,
  revertirCargaMunicipal,
} from "@/lib/tucus-datos";
import { texto, uuid } from "@/lib/validations/comunes";

/**
 * Las acciones del panel municipal sobre los Tucus: congelar una cuenta,
 * revertir una compra o una visita y pausar las cargas de un local.
 *
 * Mismas reglas que las de `src/actions/admin.ts`: `requerirAdmin()` antes que
 * nada, el formulario sólo manda ids y un motivo, el alcance del
 * administrador de demostración lo verifica la escritura contra la base, y
 * cada decisión queda en `RegistroDeAdmin` en la misma transacción. Al
 * terminar redirigen con un `?aviso=`.
 */

const RUTA_TUCUS = "/admin/tucus";

const MENSAJE_ERROR =
  "No pudimos completar la operación. Probá de nuevo en un momento.";
const MENSAJE_CAMBIO =
  "Alguien más cambió esto mientras lo tenías abierto, así que no se aplicó nada. Recargá la página para ver cómo quedó.";
const MENSAJE_NO_EN_DEMO =
  "No disponible en la demostración: sólo se puede actuar sobre cuentas y locales de ejemplo.";

const motivoSchema = z.object({
  motivo: texto(MOTIVO_MINIMO, MOTIVO_MAXIMO, "El motivo"),
});

/** Igual que `accionDeAdmin`: ningún texto de una excepción llega a la pantalla. */
async function accionDeTucus(
  cuerpo: () => Promise<EstadoFormulario>,
): Promise<EstadoFormulario> {
  try {
    return await cuerpo();
  } catch (error) {
    if (esControlDeFlujoDeNext(error)) throw error;
    console.error("[admin-tucus]", error);
    return estadoDeError(MENSAJE_ERROR);
  }
}

function leerMotivo(valor: string | undefined): { ok: true; motivo: string } | { ok: false; estado: EstadoFormulario } {
  const validacion = motivoSchema.safeParse({ motivo: valor });
  return validacion.success
    ? { ok: true, motivo: validacion.data.motivo }
    : { ok: false, estado: estadoDesdeZod(validacion.error) };
}

// --------------------------------------------------------------------------
// Congelar
// --------------------------------------------------------------------------

async function congelamiento(congelar: boolean, datos: FormData): Promise<EstadoFormulario> {
  return accionDeTucus(async () => {
    const admin = await requerirAdmin();
    const campos = camposDeTexto(datos, ["id", "motivo"]);

    const id = uuid.safeParse(campos.id);
    if (!id.success) return estadoDeError("No encontramos esa cuenta.");

    let motivo: string | null = null;
    if (congelar) {
      const leido = leerMotivo(campos.motivo);
      if (!leido.ok) return leido.estado;
      motivo = leido.motivo;
    }

    const resultado = await cambiarCongelamiento({
      usuarioId: id.data,
      congelar,
      motivo,
      adminId: admin.id,
      soloFicticias: admin.esDemo,
      ahora: new Date(),
    });
    if (!resultado.ok) {
      switch (resultado.motivo) {
        case "no-encontrada":
          return estadoDeError("No encontramos esa cuenta.");
        case "cambio":
          return estadoDeError(MENSAJE_CAMBIO);
        case "no-permitido":
          return estadoDeError(MENSAJE_NO_EN_DEMO);
      }
    }

    revalidatePath(RUTA_TUCUS, "layout");
    redirect(`${RUTA_TUCUS}/cuentas/${id.data}?aviso=${congelar ? "congelada" : "descongelada"}`);
  });
}

/** Congela los Tucus de una cuenta, con motivo. */
export async function congelarTucus(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return congelamiento(true, datos);
}

/** Levanta el congelamiento. */
export async function descongelarTucus(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return congelamiento(false, datos);
}

// --------------------------------------------------------------------------
// Revertir una visita
// --------------------------------------------------------------------------

/**
 * Revierte una visita y le quita al vecino sus Tucus, con motivo. Vuelve a la
 * pantalla desde la que se pidió (la ficha de la cuenta o la del local).
 */
export async function revertirVisita(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return accionDeTucus(async () => {
    const admin = await requerirAdmin();
    const campos = camposDeTexto(datos, ["id", "tipo", "motivo", "volver"]);
    const tipo = campos.tipo === "compra" ? "compra" : "visita";
    const cosa = tipo === "compra" ? "esa compra" : "esa visita";

    const id = uuid.safeParse(campos.id);
    if (!id.success) return estadoDeError(`No encontramos ${cosa}.`);

    const leido = leerMotivo(campos.motivo);
    if (!leido.ok) return leido.estado;

    const resultado = await revertirCargaMunicipal({
      tipo,
      id: id.data,
      adminId: admin.id,
      motivo: leido.motivo,
      soloDeEjemplo: admin.esDemo,
      ahora: new Date(),
    });
    if (!resultado.ok) {
      switch (resultado.motivo) {
        case "no-encontrada":
          return estadoDeError(`No encontramos ${cosa}.`);
        case "ya-anulada":
          return estadoDeError(`${cosa === "esa compra" ? "Esa compra" : "Esa visita"} ya estaba anulada o revertida.`);
        case "no-permitido":
          return estadoDeError(MENSAJE_NO_EN_DEMO);
      }
    }

    revalidatePath(RUTA_TUCUS, "layout");
    const destino =
      campos.volver === "local"
        ? `${RUTA_TUCUS}/locales/${resultado.comercioId}`
        : `${RUTA_TUCUS}/cuentas/${resultado.usuarioId}`;
    redirect(`${destino}?aviso=revertida`);
  });
}

// --------------------------------------------------------------------------
// Bloquear las visitas de un local
// --------------------------------------------------------------------------

async function bloqueo(bloquear: boolean, datos: FormData): Promise<EstadoFormulario> {
  return accionDeTucus(async () => {
    const admin = await requerirAdmin();
    const campos = camposDeTexto(datos, ["id", "motivo"]);

    const id = uuid.safeParse(campos.id);
    if (!id.success) return estadoDeError("No encontramos ese local.");

    let motivo: string | null = null;
    if (bloquear) {
      const leido = leerMotivo(campos.motivo);
      if (!leido.ok) return leido.estado;
      motivo = leido.motivo;
    }

    const resultado = await cambiarBloqueoDeVisitas({
      comercioId: id.data,
      bloquear,
      motivo,
      adminId: admin.id,
      soloDeEjemplo: admin.esDemo,
      ahora: new Date(),
    });
    if (!resultado.ok) {
      switch (resultado.motivo) {
        case "no-encontrado":
          return estadoDeError("No encontramos ese local.");
        case "cambio":
          return estadoDeError(MENSAJE_CAMBIO);
        case "no-permitido":
          return estadoDeError(MENSAJE_NO_EN_DEMO);
      }
    }

    revalidatePath(RUTA_TUCUS, "layout");
    revalidatePath("/negocios/panel", "layout");
    redirect(`${RUTA_TUCUS}/locales/${id.data}?aviso=${bloquear ? "bloqueado" : "desbloqueado"}`);
  });
}

/** El local deja de poder cargar Tucus (compras y visitas), con motivo. */
export async function bloquearVisitas(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return bloqueo(true, datos);
}

/** El local vuelve a poder cargar Tucus. */
export async function desbloquearVisitas(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return bloqueo(false, datos);
}
