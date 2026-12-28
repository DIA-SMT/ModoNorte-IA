"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  accionDeAdmin,
  MENSAJE_CAMBIO,
  motivoSchema,
} from "@/lib/accion-de-admin";
import { MOTIVO_NO_EN_DEMO, puedeGestionarCuentas } from "@/lib/admin-reglas";
import { hashearPassword } from "@/lib/auth/password";
import { hayIngresoCidituc } from "@/lib/cidituc";
import { generarClaveTemporal } from "@/lib/clave-temporal";
import type { EstadoDeClaveGenerada } from "@/lib/claves";
import { RUTA_ALTA_COMERCIO, RUTA_POSTULACION } from "@/lib/destinos";
import {
  camposDeTexto,
  ejecutarAccion,
  estadoDeError,
  estadoDesdeZod,
  type EstadoFormulario,
} from "@/lib/form";
import { crearLimiteDeRitmo, origenDeRed } from "@/lib/limite-de-ritmo";
import {
  aceptarPostulacion,
  crearPostulacion,
  rechazarPostulacion,
} from "@/lib/postulaciones-datos";
import { obtenerSesion, requerirAdmin } from "@/lib/session";
import { uuid } from "@/lib/validations/comunes";
import {
  CAMPOS_DE_POSTULACION,
  lugarSchema,
  postulacionSchema,
} from "@/lib/validations/postulacion";

const UNA_HORA = 60 * 60 * 1000;

/**
 * Los topes de la postulación, que la puede mandar cualquiera sin cuenta.
 *
 * Diez por hora y por dirección de red alcanzan para varias personas
 * postulándose desde el mismo wifi. El general es el techo de lo que puede
 * entrar aunque vengan de muchas direcciones: sin él, un script llenaría la
 * bandeja en un rato.
 */
const superaTopePorOrigen = crearLimiteDeRitmo({
  ventanaMs: UNA_HORA,
  maximo: 10,
});
const superaTopeGeneral = crearLimiteDeRitmo({
  ventanaMs: UNA_HORA,
  maximo: 100,
});

const MENSAJE_TOPE =
  "Recibimos muchas postulaciones seguidas. Esperá un rato y volvé a enviarla.";

/** Recibe la postulación de un local. No pide sesión y no crea ninguna cuenta. */
export async function enviarPostulacion(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return ejecutarAccion(async () => {
    // Con CiDiTuc, quién es la persona lo dice CiDiTuc: va por el alta. La
    // administración puede seguir cargando una a nombre de alguien.
    const sesion = await obtenerSesion();
    if (sesion?.rol !== "ADMIN" && (sesion || hayIngresoCidituc())) {
      redirect(RUTA_ALTA_COMERCIO);
    }

    // Un campo que las personas no ven y los robots completan. Se le contesta
    // como si hubiera salido bien, para no enseñarle a esquivarlo.
    if (datos.get("empresa")) redirect(`${RUTA_POSTULACION}?enviada=si`);

    const validacion = postulacionSchema.safeParse({
      ...camposDeTexto(datos, CAMPOS_DE_POSTULACION),
      aceptaCondiciones: datos.get("aceptaCondiciones"),
    });
    if (!validacion.success) return estadoDesdeZod(validacion.error);

    // Después de validar: un error de tipeo no gasta un intento.
    if (
      superaTopePorOrigen(origenDeRed(await headers())) ||
      superaTopeGeneral("todas")
    ) {
      return estadoDeError(MENSAJE_TOPE);
    }

    const {
      aceptaCondiciones: _aceptadas,
      documento,
      ...resto
    } = validacion.data;
    // El esquema ya rechazó el vacío; esto se lo dice al compilador.
    if (documento === null) return estadoDeError("Falta el DNI o el CUIL.");

    await crearPostulacion({ ...resto, documento });
    revalidatePath("/admin", "layout");
    redirect(`${RUTA_POSTULACION}?enviada=si`);
  });
}

/** Tope de claves por administrador, como en `src/actions/admin.ts`. */
const superaTopeDeClaves = crearLimiteDeRitmo({
  ventanaMs: 10 * 60 * 1000,
  maximo: 20,
});

/**
 * Acepta una postulación. La clave temporal vuelve en el estado, una sola vez,
 * igual que en `crearCuentaDeComerciante`: por eso no termina en una
 * redirección.
 */
export async function aceptarPostulacionDeLocal(
  _estado: EstadoDeClaveGenerada,
  datos: FormData,
): Promise<EstadoDeClaveGenerada> {
  return accionDeAdmin<EstadoDeClaveGenerada>(async () => {
    const admin = await requerirAdmin();
    const permiso = puedeGestionarCuentas(admin);
    if (!permiso.ok) return estadoDeError(permiso.motivo);

    const campos = camposDeTexto(datos, ["id", "planta", "numeroLocal"]);
    const id = uuid.safeParse(campos.id);
    if (!id.success) return estadoDeError("No encontramos esa postulación.");
    const lugar = lugarSchema.safeParse(campos);
    if (!lugar.success) return estadoDesdeZod(lugar.error);

    if (superaTopeDeClaves(admin.id)) {
      return estadoDeError(
        "Generaste muchas claves seguidas. Esperá unos minutos y volvé a probar.",
      );
    }

    const clave = generarClaveTemporal();
    const resultado = await aceptarPostulacion({
      id: id.data,
      lugar: lugar.data,
      passwordHash: await hashearPassword(clave),
      quien: { adminId: admin.id, adminEsDemo: admin.esDemo },
      ahora: new Date(),
    });

    if (!resultado.ok) {
      switch (resultado.motivo) {
        case "no-encontrada":
          return estadoDeError("No encontramos esa postulación.");
        case "cambio":
          return estadoDeError(MENSAJE_CAMBIO);
        case "no-permitido":
          return estadoDeError(MOTIVO_NO_EN_DEMO);
        case "correo-en-uso":
          return estadoDeError(
            "Ya hay una cuenta con ese correo, así que no se creó nada. Si es la misma persona, que entre con esa cuenta y pida el alta desde ahí.",
          );
        case "documento-en-uso":
          return estadoDeError(
            "Ya hay una cuenta con ese documento, así que no se creó nada. Si es la misma persona, que entre con esa cuenta y pida el alta desde ahí.",
          );
      }
    }

    revalidatePath("/admin", "layout");
    revalidatePath("/locales");
    revalidatePath(`/locales/${resultado.slug}`);
    return {
      ok: true,
      mensaje: "Postulación aceptada.",
      generada: { clave, ...resultado.cuenta },
    };
  });
}

/** Rechaza una postulación, con el motivo que se le va a escribir. */
export async function rechazarPostulacionDeLocal(
  _estado: EstadoFormulario,
  datos: FormData,
): Promise<EstadoFormulario> {
  return accionDeAdmin(async () => {
    const admin = await requerirAdmin();
    const campos = camposDeTexto(datos, ["id", "motivo"]);
    const id = uuid.safeParse(campos.id);
    if (!id.success) return estadoDeError("No encontramos esa postulación.");
    const motivo = motivoSchema.safeParse({ motivo: campos.motivo });
    if (!motivo.success) return estadoDesdeZod(motivo.error);

    const resultado = await rechazarPostulacion({
      id: id.data,
      motivo: motivo.data.motivo,
      quien: { adminId: admin.id, adminEsDemo: admin.esDemo },
      ahora: new Date(),
    });
    if (!resultado.ok) {
      return estadoDeError(
        resultado.motivo === "cambio" ? MENSAJE_CAMBIO : MOTIVO_NO_EN_DEMO,
      );
    }

    revalidatePath("/admin", "layout");
    redirect(`/admin/postulaciones/${id.data}`);
  });
}
