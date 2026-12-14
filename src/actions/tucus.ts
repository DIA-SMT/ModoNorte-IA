"use server";

import { redirect } from "next/navigation";

import { esCodigo, normalizarCodigoCorto } from "@/lib/canjes";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import { contextoDeAccion } from "@/lib/panel";
import { requerirSesion } from "@/lib/session";
import {
  buscarPasePorCodigoCorto,
  paseDelUsuario,
  registrarAnulacionDeVisita,
  registrarVisita,
} from "@/lib/tucus-datos";

/**
 * Los Tucus desde los formularios: el vecino renueva su QR, el comercio lo
 * busca, suma la visita y, si se equivocó, la anula.
 *
 * La misma forma que las acciones de los canjes (src/actions/canjes.ts):
 * quién es sale de la sesión, lo de afuera se valida, hay tope de ritmo, la
 * escritura vuelve a aplicar las reglas en una transacción, y todo termina en
 * una redirección con una palabra clave que la página traduce. Los códigos no
 * se escriben en los logs.
 */

const RUTA_MIS_TUCUS = "/mis-tucus";
const RUTA_VISITA = "/negocios/panel/visita";

const DIEZ_MINUTOS = 10 * 60 * 1000;

/** QR nuevos pedidos a mano: diez cada diez minutos por persona. */
const superaTopeDePases = crearLimiteDeRitmo({ ventanaMs: DIEZ_MINUTOS, maximo: 10 });

/**
 * Búsquedas de código corto por comerciante: treinta cada diez minutos.
 *
 * El código de un pase tiene seis caracteres y se busca entre **todos** los
 * pases vivos del Mercado, no sólo los de un local como en los canjes: el
 * tope es lo que vuelve inútil probar al azar. Treinta intentos contra unos
 * cientos de pases vivos en un universo de 387 millones es una lotería. El QR
 * no pasa por acá.
 */
const superaTopeDeBusquedas = crearLimiteDeRitmo({ ventanaMs: DIEZ_MINUTOS, maximo: 30 });

/** Visitas sumadas o anuladas por comerciante: sesenta cada diez minutos. */
const superaTopeDeVisitas = crearLimiteDeRitmo({ ventanaMs: DIEZ_MINUTOS, maximo: 60 });

// --------------------------------------------------------------------------
// Vecino
// --------------------------------------------------------------------------

/** «Generar otro QR»: pisa el pase actual con uno nuevo. */
export async function renovarMiQr(): Promise<void> {
  const sesion = await requerirSesion();

  if (superaTopeDePases(sesion.id)) redirect(`${RUTA_MIS_TUCUS}?aviso=ritmo`);

  try {
    await paseDelUsuario(sesion.id, new Date(), { nuevo: true });
  } catch (error) {
    console.error("[tucus] no se pudo renovar el QR:", nombreDelError(error));
    redirect(`${RUTA_MIS_TUCUS}?aviso=error`);
  }
  redirect(`${RUTA_MIS_TUCUS}?aviso=nuevo`);
}

// --------------------------------------------------------------------------
// Comercio
// --------------------------------------------------------------------------

/**
 * Busca el código corto que el comerciante tipeó y lo lleva a la pantalla de
 * esa visita. Lo que viaja en la URL es el código largo del pase, igual que si
 * hubiera escaneado el QR.
 */
export async function buscarVecino(datos: FormData): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto || contexto.comercio.estado !== "APROBADO") redirect(RUTA_VISITA);
  const { sesion } = contexto;

  if (superaTopeDeBusquedas(sesion.id)) redirect(`${RUTA_VISITA}?aviso=ritmo`);

  const codigoCorto = normalizarCodigoCorto(datos.get("codigo"));
  if (!codigoCorto) redirect(`${RUTA_VISITA}?aviso=no-encontrado`);

  let codigo: string | null;
  try {
    codigo = await buscarPasePorCodigoCorto(codigoCorto, new Date());
  } catch (error) {
    console.error("[tucus] no se pudo buscar:", nombreDelError(error));
    redirect(`${RUTA_VISITA}?aviso=error`);
  }

  redirect(codigo ? `${RUTA_VISITA}?p=${codigo}` : `${RUTA_VISITA}?aviso=no-encontrado`);
}

/**
 * Suma la visita del dueño del pase. Se usa con `.bind(null, codigo)`: el
 * código viaja en un campo oculto, así que se valida su forma; lo demás lo
 * decide `registrarVisita` con el `comercioId` de la sesión.
 */
export async function sumarVisita(codigo: string): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_VISITA);
  const { sesion, comercio } = contexto;

  if (!esCodigo(codigo)) redirect(`${RUTA_VISITA}?aviso=no-encontrado`);
  if (superaTopeDeVisitas(sesion.id)) redirect(`${RUTA_VISITA}?aviso=ritmo`);

  let destino: string;
  try {
    const resultado = await registrarVisita({
      codigo,
      comercioId: comercio.id,
      comercianteId: sesion.id,
      ahora: new Date(),
    });
    if (resultado.ok) {
      destino = `${RUTA_VISITA}?listo=${encodeURIComponent(resultado.nombre)}`;
    } else if (resultado.motivo === "no-encontrado") {
      destino = `${RUTA_VISITA}?aviso=no-encontrado`;
    } else {
      // De vuelta a la pantalla del pase, que lee todo de nuevo y dice por qué.
      destino = `${RUTA_VISITA}?p=${codigo}`;
    }
  } catch (error) {
    console.error("[tucus] no se pudo sumar la visita:", nombreDelError(error));
    destino = `${RUTA_VISITA}?p=${codigo}&aviso=error`;
  }

  redirect(destino);
}

/** Anula una visita de este local, dentro de las 24 horas. */
export async function anularVisita(datos: FormData): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_VISITA);
  const { sesion, comercio } = contexto;

  if (superaTopeDeVisitas(sesion.id)) redirect(`${RUTA_VISITA}?aviso=ritmo`);

  const id = datos.get("id");
  let aviso: string;
  try {
    const resultado = await registrarAnulacionDeVisita({
      visitaId: typeof id === "string" ? id : "",
      comercioId: comercio.id,
      usuarioId: sesion.id,
      ahora: new Date(),
    });
    aviso = resultado.ok ? "anulada" : resultado.motivo;
  } catch (error) {
    console.error("[tucus] no se pudo anular la visita:", nombreDelError(error));
    aviso = "error";
  }

  redirect(`${RUTA_VISITA}?aviso=${aviso}`);
}

/** Lo mismo que en los canjes: de un error de Prisma, sólo clase y código. */
function nombreDelError(error: unknown): string {
  if (!(error instanceof Error)) return "error desconocido";
  if (!error.name.startsWith("PrismaClient")) {
    return `${error.name}: ${error.message}`;
  }
  const codigo = (error as { code?: unknown }).code;
  return typeof codigo === "string" ? `${error.name} ${codigo}` : error.name;
}
