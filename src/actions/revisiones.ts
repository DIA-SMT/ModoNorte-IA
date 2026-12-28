"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  accionDeAdmin,
  MENSAJE_CAMBIO,
  motivoSchema,
  versionSchema,
} from "@/lib/accion-de-admin";
import {
  camposDeTexto,
  estadoDeError,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import {
  bajarCambio,
  publicarCambio,
  rechazarCambio,
  type ResultadoDeRevision,
} from "@/lib/revision-datos";
import { requerirAdmin } from "@/lib/session";
import { uuid } from "@/lib/validations/comunes";

/**
 * Las decisiones sobre los cambios de ficha de un local aprobado.
 *
 * La misma forma que las de `src/actions/admin.ts`: primero el rol, contra la
 * base; después lo que vino en el formulario, validado; y la escritura,
 * condicional y con su renglón de auditoría, en `src/lib/revision-datos.ts`.
 */

const BANDEJA = "/admin/revisiones";
const DE_MIGUE = `${BANDEJA}/migue`;

function terminar(
  resultado: ResultadoDeRevision,
  destino: string,
): EstadoFormulario {
  if (!resultado.ok) {
    switch (resultado.motivo) {
      case "no-encontrado":
        return estadoDeError(
          "Ese cambio ya no está: puede que el comerciante lo haya sacado. Recargá la página.",
        );
      case "cambio":
        return estadoDeError(MENSAJE_CAMBIO);
      case "no-permitido":
        return estadoDeError(resultado.texto);
    }
  }

  const { slug } = resultado.comercio;
  revalidatePath("/admin", "layout");
  revalidatePath("/negocios/panel", "layout");
  revalidatePath("/locales");
  revalidatePath(`/locales/${slug}`);
  revalidatePath("/beneficios");
  redirect(destino);
}

/** El cambio pasa a verse en la página del local. */
export async function aprobarCambioDeFicha(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return accionDeAdmin(async () => {
    const admin = await requerirAdmin();
    const campos = camposDeTexto(datos, ["id", "version"]);
    const id = uuid.safeParse(campos.id);
    const version = versionSchema.safeParse(campos.version);
    if (!id.success || !version.success) return estadoDeError(MENSAJE_CAMBIO);

    return terminar(
      await publicarCambio({
        cambioId: id.data,
        version: version.data,
        quien: { adminId: admin.id, adminEsDemo: admin.esDemo },
        ahora: new Date(),
      }),
      `${BANDEJA}?aviso=publicado`,
    );
  });
}

/** El cambio no se publica, con el motivo que va a leer el comerciante. */
export async function rechazarCambioDeFicha(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return accionDeAdmin(async () => {
    const admin = await requerirAdmin();
    const campos = camposDeTexto(datos, ["id", "version", "motivo"]);
    const id = uuid.safeParse(campos.id);
    const version = versionSchema.safeParse(campos.version);
    if (!id.success || !version.success) return estadoDeError(MENSAJE_CAMBIO);
    const motivo = motivoSchema.safeParse({ motivo: campos.motivo });
    if (!motivo.success) return estadoDesdeZod(motivo.error);

    return terminar(
      await rechazarCambio({
        cambioId: id.data,
        version: version.data,
        motivo: motivo.data.motivo,
        quien: { adminId: admin.id, adminEsDemo: admin.esDemo },
        ahora: new Date(),
      }),
      `${BANDEJA}?aviso=no-publicado`,
    );
  });
}

/** Saca del sitio algo que había publicado Migue, y vuelve a lo de antes. */
export async function bajarCambioDeMigue(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return accionDeAdmin(async () => {
    const admin = await requerirAdmin();
    const campos = camposDeTexto(datos, ["id", "motivo"]);
    const id = uuid.safeParse(campos.id);
    if (!id.success) return estadoDeError(MENSAJE_CAMBIO);
    const motivo = motivoSchema.safeParse({ motivo: campos.motivo });
    if (!motivo.success) return estadoDesdeZod(motivo.error);

    return terminar(
      await bajarCambio({
        cambioId: id.data,
        motivo: motivo.data.motivo,
        quien: { adminId: admin.id, adminEsDemo: admin.esDemo },
        ahora: new Date(),
      }),
      `${DE_MIGUE}?aviso=bajado`,
    );
  });
}
