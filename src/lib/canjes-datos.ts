import { randomUUID } from "node:crypto";

import { Prisma, type EstadoCanje } from "@prisma/client";

import {
  generarCodigo,
  generarCodigoCorto,
  nombreDePila,
  puedeAnular,
  puedeConfirmar,
  puedeEmitir,
  vencimientoDelCodigo,
  PLAZO_DE_ANULACION,
  type MotivoDeNoConfirmar,
  type VeredictoDeAnulacion,
  type VeredictoDeEmision,
} from "@/lib/canjes";
import { prisma } from "@/lib/db";
import { esUuid } from "@/lib/filtros-publicos";
import { paginar } from "@/lib/paginacion";
import {
  cobrarCanje,
  devolverCanje,
  SaldoInsuficiente,
  saldoDelVecinoEnLocal,
} from "@/lib/tucus-datos";

/**
 * Lo que los canjes leen y escriben en la base.
 *
 * Las reglas están en `src/lib/canjes.ts` y no tocan la base; esto es lo que
 * las hace cumplir cuando dos cosas pasan a la vez. Tres ideas sostienen todo
 * el archivo:
 *
 *  · **Cada consulta lleva de quién es.** Del lado del vecino, su `usuarioId`;
 *    del lado del comercio, su `comercioId`. Los dos salen de la sesión, nunca
 *    de un parámetro. Un canje ajeno no «da prohibido»: no aparece, igual que
 *    uno que no existe.
 *  · **El código largo no sale de acá salvo para su dueño.** Lo selecciona una
 *    sola consulta, `obtenerCanjeDelUsuario`. Ninguna de las del comercio lo
 *    trae: quien está en el mostrador confirma por id.
 *  · **Lo que decide una escritura va en su `where`.** Leer, decidir y después
 *    escribir deja un hueco por donde entran dos confirmaciones del mismo
 *    código; un `UPDATE … WHERE estado = 'EMITIDO'` no.
 *
 * La hora es siempre la de la aplicación (`ahora`), nunca la de la base: el
 * vencimiento se escribe y se compara con el mismo reloj.
 *
 * Sólo servidor.
 */

type Cliente = Prisma.TransactionClient;

// --------------------------------------------------------------------------
// Qué se lee
// --------------------------------------------------------------------------

/** Lo que las reglas necesitan saber de un cupón. */
const CUPON_PARA_REGLAS = {
  id: true,
  comercioId: true,
  estado: true,
  pausadoPorAdmin: true,
  vigenteDesde: true,
  vigenteHasta: true,
  cupoTotal: true,
  canjesRealizados: true,
  limitePorUsuario: true,
  tucusPorCanje: true,
} satisfies Prisma.CuponSelect;

/** Lo que se muestra de un cupón al lado de un código. */
const CUPON_EN_CANJE = {
  ...CUPON_PARA_REGLAS,
  titulo: true,
  detalle: true,
  sello: true,
  condiciones: true,
} satisfies Prisma.CuponSelect;

// --------------------------------------------------------------------------
// Vecino: pedir un código
// --------------------------------------------------------------------------

/**
 * Todo lo que hace falta para decidir si esa persona puede pedir ese cupón: el
 * cupón, su comercio y los canjes que ya tiene para él. `null` si el cupón no
 * existe.
 *
 * Trae el `usuarioId` del comercio —para saber si es el dueño— que las
 * consultas públicas dejan afuera a propósito. Se usa para decidir y no se
 * muestra.
 */
export async function datosParaEmitir(
  usuarioId: string,
  cuponId: string,
  cliente: Cliente = prisma,
) {
  if (!esUuid(cuponId)) return null;

  const [cupon, canjes] = await Promise.all([
    cliente.cupon.findUnique({
      where: { id: cuponId.toLowerCase() },
      select: {
        ...CUPON_PARA_REGLAS,
        comercio: { select: { id: true, estado: true, usuarioId: true } },
      },
    }),
    cliente.canje.findMany({
      where: { usuarioId, cuponId: cuponId.toLowerCase() },
      select: { id: true, estado: true, expiraEn: true },
    }),
  ]);

  if (!cupon) return null;

  // Los Tucus importan sólo si el cupón cuesta algo. Dentro de la transacción
  // de `emitirCanje` se leen con el mismo cliente.
  const saldoEnLocal = cupon.tucusPorCanje
    ? ((
        await cliente.saldoDeTucus.findUnique({
          where: { usuarioId_comercioId: { usuarioId, comercioId: cupon.comercioId } },
          select: { saldo: true },
        })
      )?.saldo ?? 0)
    : 0;

  return { cupon, canjes, saldoEnLocal };
}

type CanjeMinimo = { id: string; estado: EstadoCanje; expiraEn: Date };

/** `puedeEmitir`, con los datos como los devuelve `datosParaEmitir`. */
export function veredictoDeEmision(
  datos: NonNullable<Awaited<ReturnType<typeof datosParaEmitir>>>,
  usuario: { id: string; rol: "VECINO" | "COMERCIANTE" | "ADMIN" },
  ahora: Date,
): VeredictoDeEmision<CanjeMinimo> {
  return puedeEmitir({
    cupon: datos.cupon,
    comercio: datos.cupon.comercio,
    usuario,
    canjesDelUsuario: datos.canjes,
    saldoEnLocal: datos.saldoEnLocal,
    ahora,
  });
}

/** Cuántas veces se prueba otro código corto si el que salió ya estaba. */
const INTENTOS_DE_CODIGO = 5;

/** El código corto que salió ya lo tiene otro canje vivo del mismo local. */
class CodigoRepetido extends Error {}

function esChoqueDeCodigo(error: unknown): boolean {
  return (
    error instanceof CodigoRepetido ||
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002")
  );
}

export type ResultadoDeEmision =
  | { ok: true; canjeId: string }
  | { ok: false; veredicto: Extract<VeredictoDeEmision<never>, { ok: false }> }
  | { ok: false; veredicto: null };

/**
 * Le da a esa persona un código para ese cupón: el que ya tiene vigente, o uno
 * nuevo.
 *
 * **No reserva cupo.** El cupo se consume al confirmar; acá sólo queda
 * registrado que se pidió un código.
 *
 * Va en una transacción con un candado por (persona, cupón) —un *advisory
 * lock* de PostgreSQL, que se suelta solo al terminar— para que dos toques
 * seguidos al botón no dejen dos códigos vivos: el segundo espera, encuentra
 * el del primero y lo reutiliza. No es lo que impide canjear de más —eso lo
 * garantiza la confirmación—, es lo que hace que «pedirlo de nuevo muestra el
 * mismo» sea cierto siempre.
 *
 * El código corto es único por cupón en la base (`@@unique`), pero el
 * comerciante lo tipea sin decir de qué cupón es: se busca entre todos los de
 * su local. Por eso antes de crear se mira que no haya otro vivo con el mismo
 * en ese local. Si lo hay —o si la base rechaza el alta por repetido (P2002)—
 * se prueba con otro, unas pocas veces. Tiene que reintentarse la transacción
 * entera: después de un error, PostgreSQL no deja seguir usándola.
 */
export async function emitirCanje(
  usuario: { id: string; rol: "VECINO" | "COMERCIANTE" | "ADMIN" },
  cuponId: string,
  ahora: Date,
): Promise<ResultadoDeEmision> {
  if (!esUuid(cuponId)) return { ok: false, veredicto: null };
  const id = cuponId.toLowerCase();

  for (let intento = 1; ; intento++) {
    try {
      return await prisma.$transaction(
        async (tx): Promise<ResultadoDeEmision> => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`canje:${usuario.id}:${id}`}, 0))`;

          const datos = await datosParaEmitir(usuario.id, id, tx);
          if (!datos) return { ok: false, veredicto: null };

          const veredicto = veredictoDeEmision(datos, usuario, ahora);
          if (!veredicto.ok) return { ok: false, veredicto };
          if (veredicto.reutilizar) {
            return { ok: true, canjeId: veredicto.reutilizar.id };
          }

          const codigoCorto = generarCodigoCorto();
          const repetido = await tx.canje.count({
            where: {
              codigoCorto,
              estado: "EMITIDO",
              expiraEn: { gt: ahora },
              cupon: { comercioId: datos.cupon.comercioId },
            },
          });
          if (repetido > 0) throw new CodigoRepetido();

          const canjeId = randomUUID();
          await tx.canje.create({
            data: {
              id: canjeId,
              cuponId: id,
              usuarioId: usuario.id,
              codigo: generarCodigo(),
              codigoCorto,
              estado: "EMITIDO",
              emitidoEn: ahora,
              expiraEn: vencimientoDelCodigo(ahora),
              tucusPorCanje: datos.cupon.tucusPorCanje,
            },
            select: { id: true },
          });

          return { ok: true, canjeId };
        },
        OPCIONES_DE_TRANSACCION,
      );
    } catch (error) {
      if (esChoqueDeCodigo(error) && intento < INTENTOS_DE_CODIGO) continue;
      throw error;
    }
  }
}

// --------------------------------------------------------------------------
// Vecino: sus códigos
// --------------------------------------------------------------------------

/**
 * Lo que el vecino ve de un canje suyo. Es **el único lugar que selecciona
 * `codigo`**: el token largo, el que va adentro del QR.
 */
const CANJE_DEL_VECINO = {
  id: true,
  codigo: true,
  codigoCorto: true,
  tucusPorCanje: true,
  estado: true,
  emitidoEn: true,
  expiraEn: true,
  canjeadoEn: true,
  anuladoEn: true,
  actualizadoEn: true,
  cupon: {
    select: {
      id: true,
      titulo: true,
      detalle: true,
      sello: true,
      limitePorUsuario: true,
      comercio: {
        select: { nombre: true, slug: true, planta: true, numeroLocal: true },
      },
    },
  },
} satisfies Prisma.CanjeSelect;

export type CanjeDelVecino = Prisma.CanjeGetPayload<{
  select: typeof CANJE_DEL_VECINO;
}>;

/**
 * Un canje **de esa persona**, o `null`: el id no es un UUID, no existe o es de
 * otro. Las tres cosas se ven igual desde afuera.
 */
export async function obtenerCanjeDelUsuario(
  usuarioId: string,
  id: string,
): Promise<CanjeDelVecino | null> {
  if (!esUuid(id)) return null;

  return prisma.canje.findFirst({
    where: { id: id.toLowerCase(), usuarioId },
    select: CANJE_DEL_VECINO,
  });
}

/**
 * Sólo el estado de un canje de esa persona, para la consulta periódica de la
 * pantalla del QR. Misma regla: ajeno e inexistente son `null`.
 */
export async function estadoDelCanjeDelUsuario(
  usuarioId: string,
  id: string,
): Promise<{ estado: EstadoCanje; expiraEn: Date } | null> {
  if (!esUuid(id)) return null;

  return prisma.canje.findFirst({
    where: { id: id.toLowerCase(), usuarioId },
    select: { estado: true, expiraEn: true },
  });
}

/** Sin el código largo: la lista no lo necesita. */
const CANJE_EN_LISTA = {
  id: true,
  codigoCorto: true,
  estado: true,
  emitidoEn: true,
  expiraEn: true,
  canjeadoEn: true,
  anuladoEn: true,
  actualizadoEn: true,
  cupon: {
    select: {
      titulo: true,
      sello: true,
      comercio: { select: { nombre: true } },
    },
  },
} satisfies Prisma.CanjeSelect;

export type CanjeEnLista = Prisma.CanjeGetPayload<{
  select: typeof CANJE_EN_LISTA;
}>;

/** Más que esto no entra en una pantalla; lo viejo deja de interesar. */
export const MAXIMO_DE_CANJES_EN_LISTA = 60;

/** Los canjes de una persona, del más nuevo al más viejo. */
export async function listarCanjesDelUsuario(
  usuarioId: string,
): Promise<CanjeEnLista[]> {
  return prisma.canje.findMany({
    where: { usuarioId },
    select: CANJE_EN_LISTA,
    orderBy: [{ emitidoEn: "desc" }, { id: "asc" }],
    take: MAXIMO_DE_CANJES_EN_LISTA,
  });
}

// --------------------------------------------------------------------------
// Comercio: el mostrador
// --------------------------------------------------------------------------

/**
 * Lo que se lee de un canje para el mostrador. No está `codigo`. El nombre del
 * vecino se lee entero y sale de acá recortado al de pila (`aMostrador`): nada
 * más de sus datos llega a la pantalla del comercio.
 */
const CANJE_EN_MOSTRADOR = {
  id: true,
  estado: true,
  expiraEn: true,
  canjeadoEn: true,
  usuarioId: true,
  tucusPorCanje: true,
  usuario: { select: { nombre: true } },
  cupon: { select: CUPON_EN_CANJE },
} satisfies Prisma.CanjeSelect;

type FilaDeMostrador = Prisma.CanjeGetPayload<{
  select: typeof CANJE_EN_MOSTRADOR;
}>;

export type CanjeEnMostrador = Omit<FilaDeMostrador, "usuario"> & {
  /** Sólo el nombre de pila. */
  vecino: string;
};

function aMostrador(fila: FilaDeMostrador): CanjeEnMostrador {
  const { usuario, ...canje } = fila;
  return { ...canje, vecino: nombreDePila(usuario.nombre) };
}

/** Un canje **de un cupón de ese comercio**, por id. */
export async function obtenerCanjeDelComercio(
  comercioId: string,
  id: string,
): Promise<CanjeEnMostrador | null> {
  if (!esUuid(id)) return null;

  const fila = await prisma.canje.findFirst({
    where: { id: id.toLowerCase(), cupon: { comercioId } },
    select: CANJE_EN_MOSTRADOR,
  });
  return fila ? aMostrador(fila) : null;
}

/**
 * El canje que corresponde al código largo de un QR, **si es de ese comercio**.
 *
 * El código de otro local devuelve `null`, lo mismo que uno inventado: escanear
 * un QR ajeno no cuenta ni siquiera que existe. `codigo` tiene que venir ya
 * validado con `esCodigo`.
 */
export async function buscarCanjePorCodigo(
  comercioId: string,
  codigo: string,
): Promise<CanjeEnMostrador | null> {
  const fila = await prisma.canje.findFirst({
    where: { codigo, cupon: { comercioId } },
    select: CANJE_EN_MOSTRADOR,
  });
  return fila ? aMostrador(fila) : null;
}

/**
 * El id del canje que corresponde a un código corto tipeado, o `null`.
 *
 * Se busca **sólo entre los códigos vigentes de los cupones de ese comercio**:
 * seis caracteres se pueden adivinar, y lo que lo vuelve inútil es que el
 * universo donde hay que acertar sea el puñado de códigos que ese local tiene
 * vivos en este momento —más el tope de intentos de la acción—. Uno vencido,
 * usado o de otro local no se encuentra.
 *
 * `codigoCorto` tiene que venir de `normalizarCodigoCorto`.
 */
export async function buscarCanjePorCodigoCorto(
  comercioId: string,
  codigoCorto: string,
  ahora: Date,
): Promise<string | null> {
  const canje = await prisma.canje.findFirst({
    where: {
      codigoCorto,
      estado: "EMITIDO",
      expiraEn: { gt: ahora },
      cupon: { comercioId },
    },
    select: { id: true },
    orderBy: [{ emitidoEn: "desc" }, { id: "asc" }],
  });
  return canje?.id ?? null;
}

/** Cuántas veces ya canjeó ese vecino ese cupón. */
export async function contarCanjeados(
  usuarioId: string,
  cuponId: string,
  cliente: Cliente = prisma,
): Promise<number> {
  return cliente.canje.count({
    where: { usuarioId, cuponId, estado: "CANJEADO" },
  });
}

/** `puedeConfirmar`, con un canje como lo devuelven las consultas de arriba. */
export async function veredictoDeConfirmacion(
  canje: CanjeEnMostrador,
  quien: { usuarioId: string; comercio: { id: string; estado: "PENDIENTE" | "APROBADO" | "RECHAZADO" } },
  ahora: Date,
) {
  return puedeConfirmar({
    canje,
    cupon: canje.cupon,
    // El canje ya se buscó con el `comercioId` de quien mira: si llegó hasta
    // acá, el comercio del cupón es el suyo.
    comercio: { id: canje.cupon.comercioId, estado: quien.comercio.estado },
    comercioDelQueConfirma: quien.comercio,
    usuarioQueConfirmaId: quien.usuarioId,
    canjeadosDelVecino: await contarCanjeados(canje.usuarioId, canje.cupon.id),
    saldoDelVecino: canje.tucusPorCanje
      ? await saldoDelVecinoEnLocal(canje.usuarioId, canje.cupon.comercioId)
      : undefined,
    ahora,
  });
}

// --------------------------------------------------------------------------
// Comercio: confirmar
// --------------------------------------------------------------------------

/**
 * Tiempos de las transacciones. Más holgados que los cinco segundos de Prisma:
 * una confirmación puede tener que esperar a que termine otra del mismo cupón,
 * y es preferible que espere a que le diga al comerciante «probá de nuevo» con
 * el vecino parado enfrente.
 *
 * `ReadCommitted` es el nivel por defecto de PostgreSQL; va escrito porque la
 * corrección de `registrarConfirmacion` depende de él (ver ahí).
 */
const OPCIONES_DE_TRANSACCION = {
  maxWait: 10_000,
  timeout: 15_000,
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
} as const;

/** Un paso de la confirmación no se cumplió: se deshace todo. */
class ConfirmacionRechazada extends Error {
  constructor(readonly paso: "canje" | "cupon" | "limite" | "tucus") {
    super(`Confirmación rechazada en el paso: ${paso}`);
  }
}

export type ResultadoDeConfirmacion =
  { ok: true } | { ok: false; motivo: MotivoDeNoConfirmar };

/**
 * Confirma un canje: el código pasa a CANJEADO y el cupón suma uno.
 *
 * Es **una** transacción de tres pasos, y cada paso es una sola sentencia cuyo
 * `WHERE` lleva la condición que la autoriza. Si alguno no se cumple se lanza
 * y PostgreSQL deshace los anteriores: no queda un código marcado sin su cupo
 * contado, ni al revés.
 *
 *  1. **El código.** `UPDATE canjes … WHERE id = ? AND estado = 'EMITIDO' AND
 *     "expiraEn" > ahora` y que sea de un cupón de este comercio. Tiene que
 *     tocar exactamente una fila. Dos mostradores confirmando el mismo código
 *     a la vez: el segundo `UPDATE` espera al primero y, cuando le toca,
 *     vuelve a evaluar el `WHERE` contra la fila ya cambiada —que dice
 *     CANJEADO— y no toca nada. **De un solo uso.**
 *
 *  2. **El cupo.** `UPDATE cupones SET "canjesRealizados" = "canjesRealizados"
 *     + 1 WHERE …publicado, sin pausa, en vigencia… AND ("cupoTotal" IS NULL
 *     OR "canjesRealizados" < "cupoTotal")`. Misma mecánica: con un cupo y dos
 *     códigos distintos confirmándose a la vez, el segundo espera, relee la
 *     fila con el contador ya subido y no entra. **El contador no pasa el
 *     cupo.**
 *
 *  3. **El límite por persona.** Se cuentan los CANJEADO de ese vecino para
 *     ese cupón, incluido el de recién; si son más que el límite, se deshace.
 *     Lo que hace que esta cuenta sea confiable es **el orden**: se hace
 *     después del paso 2, que dejó tomada la fila del cupón hasta el final de
 *     la transacción. Todas las confirmaciones de un mismo cupón pasan por esa
 *     fila de a una, así que cuando ésta cuenta, cualquier otra del mismo
 *     cupón o ya terminó —y en `READ COMMITTED` cada sentencia ve lo
 *     confirmado hasta ese instante, así que la cuenta la incluye— o todavía
 *     no pasó del paso 2 y va a contar después, viendo ésta. Dos códigos del
 *     mismo vecino confirmados a la vez no pasan los dos.
 *
 * No hace falta `SERIALIZABLE` ni reintentos: la fila del cupón es el candado.
 * El costo es que las confirmaciones de un mismo cupón van en fila, y duran
 * milisegundos.
 *
 * El `comercioId` sale de la sesión de quien confirma. Un canje de otro local
 * no se distingue de uno inexistente: `ajeno`, que en pantalla es «no
 * encontramos ese código».
 *
 * Cuando algo no se cumple, el motivo se averigua **después** y afuera de la
 * transacción, leyendo cómo quedó todo: es para explicarle al comerciante qué
 * pasó, no para decidir nada.
 */
export async function registrarConfirmacion({
  canjeId,
  comercio,
  usuarioId,
  ahora,
}: {
  canjeId: string;
  comercio: { id: string; estado: "PENDIENTE" | "APROBADO" | "RECHAZADO" };
  /** Quién confirma. Queda registrado en `canjeadoPorId`. */
  usuarioId: string;
  ahora: Date;
}): Promise<ResultadoDeConfirmacion> {
  if (!esUuid(canjeId)) return { ok: false, motivo: "ajeno" };
  const id = canjeId.toLowerCase();

  // De qué cupón y de qué vecino es. Son datos que no cambian nunca, así que
  // leerlos antes no abre ninguna carrera; el estado no se lee acá.
  const canje = await prisma.canje.findFirst({
    where: { id, cupon: { comercioId: comercio.id } },
    select: { cuponId: true, usuarioId: true, tucusPorCanje: true },
  });
  if (!canje) return { ok: false, motivo: "ajeno" };

  if (comercio.estado !== "APROBADO") {
    return { ok: false, motivo: "comercio-no-aprobado" };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const marcado = await tx.canje.updateMany({
        where: {
          id,
          cuponId: canje.cuponId,
          estado: "EMITIDO",
          expiraEn: { gt: ahora },
          // Nadie se confirma su propio código.
          usuarioId: { not: usuarioId },
          cupon: { comercioId: comercio.id },
        },
        data: {
          estado: "CANJEADO",
          canjeadoEn: ahora,
          canjeadoPorId: usuarioId,
        },
      });
      if (marcado.count !== 1) throw new ConfirmacionRechazada("canje");

      const contado = await tx.cupon.updateMany({
        where: {
          id: canje.cuponId,
          comercioId: comercio.id,
          comercio: { estado: "APROBADO" },
          estado: "PUBLICADO",
          pausadoPorAdmin: false,
          vigenteDesde: { lte: ahora },
          vigenteHasta: { gte: ahora },
          OR: [
            { cupoTotal: null },
            { canjesRealizados: { lt: prisma.cupon.fields.cupoTotal } },
          ],
        },
        data: { canjesRealizados: { increment: 1 } },
      });
      if (contado.count !== 1) throw new ConfirmacionRechazada("cupon");

      // Desde acá la fila del cupón es de esta transacción hasta que termine.
      const { limitePorUsuario } = await tx.cupon.findUniqueOrThrow({
        where: { id: canje.cuponId },
        select: { limitePorUsuario: true },
      });
      const canjeados = await contarCanjeados(canje.usuarioId, canje.cuponId, tx);
      if (canjeados > limitePorUsuario) throw new ConfirmacionRechazada("limite");

      // 4. **Los Tucus**, si el cupón tenía precio cuando se pidió el código.
      // Va al final: si el saldo no alcanza, se deshace todo lo de arriba y
      // el código queda como estaba, sin usar.
      if (canje.tucusPorCanje) {
        try {
          await cobrarCanje(tx, {
            usuarioId: canje.usuarioId,
            comercioId: comercio.id,
            canjeId: id,
            tucus: canje.tucusPorCanje,
            ahora,
          });
        } catch (error) {
          if (error instanceof SaldoInsuficiente) throw new ConfirmacionRechazada("tucus");
          throw error;
        }
      }
    }, OPCIONES_DE_TRANSACCION);

    return { ok: true };
  } catch (error) {
    if (!(error instanceof ConfirmacionRechazada)) throw error;
    if (error.paso === "limite") return { ok: false, motivo: "limite-alcanzado" };
    if (error.paso === "tucus") return { ok: false, motivo: "sin-tucus" };

    const actual = await obtenerCanjeDelComercio(comercio.id, id);
    if (!actual) return { ok: false, motivo: "ajeno" };

    const veredicto = await veredictoDeConfirmacion(
      actual,
      { usuarioId, comercio },
      ahora,
    );
    if (!veredicto.ok) return veredicto;

    // Cambió otra vez entre el rechazo y esta lectura. Se informa lo que frenó
    // el paso, que es lo más probable que siga siendo cierto al reintentar.
    return {
      ok: false,
      motivo: error.paso === "cupon" ? "cupo-agotado" : "ya-canjeado",
    };
  }
}

// --------------------------------------------------------------------------
// Comercio: historial y anulación
// --------------------------------------------------------------------------

/** Lo que el historial muestra de un canje. Tampoco acá está `codigo`. */
const CANJE_EN_HISTORIAL = {
  id: true,
  estado: true,
  canjeadoEn: true,
  anuladoEn: true,
  actualizadoEn: true,
  usuario: { select: { nombre: true } },
  cupon: { select: { id: true, titulo: true, sello: true } },
} satisfies Prisma.CanjeSelect;

type FilaDeHistorial = Prisma.CanjeGetPayload<{
  select: typeof CANJE_EN_HISTORIAL;
}>;

export type CanjeEnHistorial = Omit<FilaDeHistorial, "usuario" | "canjeadoEn"> & {
  canjeadoEn: Date;
  vecino: string;
  anulable: boolean;
};

export const CANJES_POR_PAGINA = 20;

/**
 * Los canjes que el local confirmó, del más reciente al más viejo.
 *
 * Son los que tienen `canjeadoEn`: los CANJEADO y los que se anularon después
 * de confirmarse. Los códigos que un vecino pidió y nunca usó no son canjes
 * del local y no aparecen.
 */
export async function listarCanjesDelComercio(
  comercioId: string,
  pagina: number,
  ahora: Date,
): Promise<{
  canjes: CanjeEnHistorial[];
  total: number;
  pagina: number;
  paginas: number;
}> {
  const donde: Prisma.CanjeWhereInput = {
    cupon: { comercioId },
    canjeadoEn: { not: null },
    estado: { in: ["CANJEADO", "ANULADO"] },
  };

  const total = await prisma.canje.count({ where: donde });
  const paginado = paginar(total, pagina, CANJES_POR_PAGINA);

  const filas = await prisma.canje.findMany({
    where: donde,
    select: CANJE_EN_HISTORIAL,
    orderBy: [{ canjeadoEn: "desc" }, { id: "asc" }],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  const canjes: CanjeEnHistorial[] = [];
  for (const { usuario, canjeadoEn, ...fila } of filas) {
    if (canjeadoEn === null) continue;
    canjes.push({
      ...fila,
      canjeadoEn,
      vecino: nombreDePila(usuario.nombre),
      anulable: puedeAnular({ estado: fila.estado, canjeadoEn }, ahora).ok,
    });
  }

  return { canjes, total, pagina: paginado.pagina, paginas: paginado.paginas };
}

export type ResultadoDeAnulacion =
  | { ok: true }
  | { ok: false; motivo: "no-encontrado" }
  | Extract<VeredictoDeAnulacion, { ok: false }>;

/**
 * Anula un canje que el local confirmó: CANJEADO → ANULADO, y el cupón resta
 * uno.
 *
 * Misma forma que la confirmación, al revés y en el mismo orden —primero el
 * canje, después el cupón—, para que una anulación y una confirmación del
 * mismo cupón nunca se esperen mutuamente. El `WHERE` del primer paso repite
 * la regla de `puedeAnular` (CANJEADO y dentro del plazo): dos anulaciones a
 * la vez restan una sola vez.
 *
 * El contador nunca baja de cero: el descuento lleva `canjesRealizados > 0`.
 * Si no descontara —no debería pasar— la anulación vale igual; lo que no se
 * puede es dejar un contador negativo.
 *
 * `canjeadoEn` y `canjeadoPorId` se conservan, y se suman `anuladoEn` y
 * `anuladoPorId`: el registro dice que se confirmó, cuándo y por quién, y que
 * después se anuló, cuándo y por quién. La fecha de anulación tiene su propia
 * columna porque `actualizadoEn` se mueve con cualquier escritura posterior.
 */
export async function registrarAnulacion({
  canjeId,
  comercioId,
  usuarioId,
  ahora,
}: {
  canjeId: string;
  comercioId: string;
  /** Quién anula. Queda registrado en `anuladoPorId`. */
  usuarioId: string;
  ahora: Date;
}): Promise<ResultadoDeAnulacion> {
  if (!esUuid(canjeId)) return { ok: false, motivo: "no-encontrado" };
  const id = canjeId.toLowerCase();

  const canje = await prisma.canje.findFirst({
    where: { id, cupon: { comercioId } },
    select: { cuponId: true, estado: true, canjeadoEn: true },
  });
  if (!canje) return { ok: false, motivo: "no-encontrado" };

  const veredicto = puedeAnular(canje, ahora);
  if (!veredicto.ok) return veredicto;

  const anulado = await prisma.$transaction(async (tx) => {
    const { count } = await tx.canje.updateMany({
      where: {
        id,
        cuponId: canje.cuponId,
        estado: "CANJEADO",
        canjeadoEn: { gt: new Date(ahora.getTime() - PLAZO_DE_ANULACION) },
        cupon: { comercioId },
      },
      data: { estado: "ANULADO", anuladoEn: ahora, anuladoPorId: usuarioId },
    });
    if (count !== 1) return false;

    await tx.cupon.updateMany({
      where: { id: canje.cuponId, comercioId, canjesRealizados: { gt: 0 } },
      data: { canjesRealizados: { decrement: 1 } },
    });

    // Si se pagó con Tucus, se devuelven en la misma transacción.
    await devolverCanje(tx, { canjeId: id, ahora });
    return true;
  }, OPCIONES_DE_TRANSACCION);

  // Otra pestaña lo anuló entre la lectura y la escritura.
  return anulado ? { ok: true } : { ok: false, motivo: "no-canjeado" };
}
