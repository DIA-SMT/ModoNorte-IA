"use server";

import { redirect } from "next/navigation";

import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import { contextoDeAccion } from "@/lib/panel";
import { obtenerSesion } from "@/lib/session";
import { leerImporte, leerNumeroDeTicket, type ReglaDelLocal } from "@/lib/tucus";
import {
  anularCompra,
  anularVisita,
  cambiarCodigoDeCaja,
  cargarCompra,
  cargarVisita,
  estadoEnCaja,
  guardarRegla,
  marcarMovimientosVistos,
  registrarLlegada,
  type EstadoEnCaja,
  type ResultadoDeLlegada,
} from "@/lib/tucus-datos";

/**
 * Los Tucus desde los formularios.
 *
 *  · El cliente escanea el QR de la caja: `avisarEnCaja` lo deja «en caja» y
 *    `consultarCaja` le dice, mientras espera, si ya le cargaron.
 *  · La caja carga la compra o la visita, y si se equivocó, la anula.
 *  · El dueño cambia la regla del local o el QR de la caja.
 *
 * La misma forma que las acciones de los canjes (src/actions/canjes.ts): quién
 * es sale de la sesión —el local, del dueño de la sesión, nunca del
 * formulario—, lo de afuera se valida, hay tope de ritmo, la escritura vuelve
 * a aplicar las reglas en una transacción, y las de la caja terminan en una
 * redirección con una palabra clave que la página traduce. Los códigos no se
 * escriben en los logs.
 */

const RUTA_CAJA = "/negocios/panel/caja";
const RUTA_TUCUS_DEL_LOCAL = "/negocios/panel/tucus";

const DIEZ_MINUTOS = 10 * 60 * 1000;

/** Escaneos por persona: treinta cada diez minutos. */
const superaTopeDeLlegadas = crearLimiteDeRitmo({ ventanaMs: DIEZ_MINUTOS, maximo: 30 });

/** Consultas mientras se espera en caja: una cada tres segundos da 200. */
const superaTopeDeConsultas = crearLimiteDeRitmo({ ventanaMs: DIEZ_MINUTOS, maximo: 300 });

/** Cargas y anulaciones por vendedor: noventa cada diez minutos. */
const superaTopeDeCargas = crearLimiteDeRitmo({ ventanaMs: DIEZ_MINUTOS, maximo: 90 });

// --------------------------------------------------------------------------
// Cliente
// --------------------------------------------------------------------------

/**
 * El cliente escaneó el QR de una caja. La llama la página al abrirse (y el
 * botón «Avisar de nuevo»): por eso no redirige, devuelve el resultado.
 */
export async function avisarEnCaja(
  codigo: string,
): Promise<ResultadoDeLlegada | { ok: false; motivo: "sin-sesion" | "ritmo" | "error" }> {
  const sesion = await obtenerSesion();
  if (!sesion) return { ok: false, motivo: "sin-sesion" };
  if (superaTopeDeLlegadas(sesion.id)) return { ok: false, motivo: "ritmo" };
  try {
    return await registrarLlegada({
      codigo: typeof codigo === "string" ? codigo : "",
      usuario: { id: sesion.id, rol: sesion.rol },
      ahora: new Date(),
    });
  } catch (error) {
    console.error("[tucus] no se pudo avisar en caja:", nombreDelError(error));
    return { ok: false, motivo: "error" };
  }
}

/** Mientras espera: ¿ya le cargaron? Si sí, ya lo vio: no se le anuncia de nuevo. */
export async function consultarCaja(
  comercioId: string,
): Promise<EstadoEnCaja | { estado: "error" }> {
  const sesion = await obtenerSesion();
  if (!sesion || superaTopeDeConsultas(sesion.id)) return { estado: "error" };
  try {
    const estado = await estadoEnCaja({
      usuarioId: sesion.id,
      comercioId: typeof comercioId === "string" ? comercioId : "",
      ahora: new Date(),
    });
    if (estado.estado === "cargada") {
      await marcarMovimientosVistos(sesion.id, estado.numero);
    }
    return estado;
  } catch (error) {
    console.error("[tucus] no se pudo consultar la caja:", nombreDelError(error));
    return { estado: "error" };
  }
}

// --------------------------------------------------------------------------
// Caja
// --------------------------------------------------------------------------

/** Lo que la caja manda en cada carga, leído y sin confiar en nada. */
function campo(datos: FormData, nombre: string): string {
  const valor = datos.get(nombre);
  return typeof valor === "string" ? valor : "";
}

/**
 * Carga una compra. El formulario trae el cliente, el importe, el ticket, la
 * clave del intento y la regla que el vendedor vio en la revisión; los Tucus
 * no viajan: los calcula el servidor. Con `visita=1`, suma también la visita
 * de hoy en la misma carga.
 */
export async function cargarCompraEnCaja(datos: FormData): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_CAJA);
  const { sesion, comercio } = contexto;

  const cliente = campo(datos, "cliente");
  const volver = `${RUTA_CAJA}?cliente=${encodeURIComponent(cliente)}`;
  if (superaTopeDeCargas(sesion.id)) redirect(`${volver}&aviso=ritmo`);

  const importe = leerImporte(campo(datos, "importe"));
  const ticket = leerNumeroDeTicket(campo(datos, "ticket"));
  const clave = campo(datos, "clave");
  const regla = Number(campo(datos, "regla"));
  if (importe === null) redirect(`${volver}&aviso=invalido`);
  if (ticket === "invalido") redirect(`${volver}&aviso=ticket-invalido`);
  if (!/^[0-9a-f-]{36}$/i.test(clave) || !Number.isSafeInteger(regla)) {
    redirect(`${volver}&aviso=error`);
  }

  let destino: string;
  try {
    const resultado = await cargarCompra({
      comercio,
      vendedorId: sesion.id,
      usuarioId: cliente,
      importeCentavos: importe,
      numeroDeTicket: ticket,
      clave: clave.toLowerCase(),
      centavosPorTucuEsperados: regla,
      conVisita: campo(datos, "visita") === "1",
      ahora: new Date(),
    });
    destino = resultado.ok
      ? `${RUTA_CAJA}?listo=${resultado.comprobante.id}`
      : `${volver}&aviso=${resultado.motivo}&importe=${importe}${campo(datos, "visita") === "1" ? "" : "&visita=0"}`;
  } catch (error) {
    console.error("[tucus] no se pudo cargar la compra:", nombreDelError(error));
    destino = `${volver}&aviso=error&importe=${importe}`;
  }
  redirect(destino);
}

/** Carga la visita de alguien que está en caja y no compró. */
export async function cargarVisitaEnCaja(datos: FormData): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_CAJA);
  const { sesion, comercio } = contexto;

  const cliente = campo(datos, "cliente");
  const volver = `${RUTA_CAJA}?cliente=${encodeURIComponent(cliente)}`;
  if (superaTopeDeCargas(sesion.id)) redirect(`${volver}&aviso=ritmo`);

  let destino: string;
  try {
    const resultado = await cargarVisita({
      comercio,
      vendedorId: sesion.id,
      usuarioId: cliente,
      ahora: new Date(),
    });
    destino = resultado.ok
      ? `${RUTA_CAJA}?aviso=visita&nombre=${encodeURIComponent(resultado.comprobante.nombre)}&tucus=${resultado.comprobante.tucus}`
      : `${volver}&aviso=${resultado.motivo}`;
  } catch (error) {
    console.error("[tucus] no se pudo cargar la visita:", nombreDelError(error));
    destino = `${volver}&aviso=error`;
  }
  redirect(destino);
}

/** Anula una compra o una visita de este local, dentro de las 24 horas. */
export async function anularCarga(datos: FormData): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_CAJA);
  const { sesion, comercio } = contexto;

  if (superaTopeDeCargas(sesion.id)) redirect(`${RUTA_CAJA}?aviso=ritmo`);

  const id = campo(datos, "id");
  const tipo = campo(datos, "tipo");
  let aviso: string;
  try {
    const argumentos = { comercioId: comercio.id, usuarioId: sesion.id, ahora: new Date() };
    const resultado =
      tipo === "compra"
        ? await anularCompra({ compraId: id, ...argumentos })
        : await anularVisita({ visitaId: id, ...argumentos });
    aviso = resultado.ok ? "anulada" : resultado.motivo;
  } catch (error) {
    console.error("[tucus] no se pudo anular la carga:", nombreDelError(error));
    aviso = "error";
  }
  redirect(`${RUTA_CAJA}?aviso=${aviso}`);
}

// --------------------------------------------------------------------------
// Dueño: la regla y el QR
// --------------------------------------------------------------------------

/**
 * Guarda la regla del local. Los pesos por Tucu llegan como importe
 * («1.000»); los Tucus por visita, como número entero.
 */
export async function guardarReglaDelLocal(datos: FormData): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_TUCUS_DEL_LOCAL);
  const { sesion, comercio } = contexto;

  const centavos = leerImporte(campo(datos, "pesos"));
  const visita = campo(datos, "visita").trim();
  const regla: ReglaDelLocal = {
    centavosPorTucu: centavos ?? Number.NaN,
    tucusPorVisita: /^\d{1,3}$/.test(visita) ? Number(visita) : Number.NaN,
  };

  let aviso: string;
  try {
    const resultado = await guardarRegla({
      comercioId: comercio.id,
      usuarioId: sesion.id,
      regla,
      ahora: new Date(),
    });
    aviso = resultado.ok ? "regla-guardada" : resultado.motivo;
  } catch (error) {
    console.error("[tucus] no se pudo guardar la regla:", nombreDelError(error));
    aviso = "error";
  }
  redirect(`${RUTA_TUCUS_DEL_LOCAL}?aviso=${aviso}`);
}

/** Un QR nuevo para la caja: el impreso deja de servir. */
export async function cambiarQrDeCaja(): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_TUCUS_DEL_LOCAL);

  let aviso = "qr-nuevo";
  try {
    await cambiarCodigoDeCaja(contexto.comercio.id);
  } catch (error) {
    console.error("[tucus] no se pudo cambiar el QR:", nombreDelError(error));
    aviso = "error";
  }
  redirect(`${RUTA_TUCUS_DEL_LOCAL}?aviso=${aviso}`);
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
