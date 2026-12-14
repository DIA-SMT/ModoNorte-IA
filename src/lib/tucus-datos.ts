import { randomUUID } from "node:crypto";

import { Prisma, type MotivoDeTucus } from "@prisma/client";

import { generarCodigo, generarCodigoCorto, nombreDePila } from "@/lib/canjes";
import { prisma } from "@/lib/db";
import { esCorreoDeDemo } from "@/lib/demo-cuentas";
import { esUuid } from "@/lib/filtros-publicos";
import {
  correspondeBienvenida,
  diaEnTucuman,
  paseVigente,
  puedeAnularVisita,
  puedeSumarVisita,
  vencimientoDelPase,
  PLAZO_DE_ANULACION_DE_VISITA,
  TUCUS_DE_BIENVENIDA,
  TUCUS_POR_VISITA,
  type MotivoDeNoAnularVisita,
  type MotivoDeNoSumar,
  type VeredictoDeVisita,
} from "@/lib/tucus";

/**
 * Las escrituras y lecturas de los Tucus.
 *
 * La regla de oro: **el saldo y la libreta se mueven juntos**. Toda escritura
 * que cambia `Usuario.saldoTucus` agrega su `MovimientoDeTucus` en la misma
 * transacción, y ninguna otra parte de la aplicación toca esa columna. Así la
 * suma de la libreta y el saldo nunca divergen, y se puede auditar cualquier
 * cuenta renglón por renglón.
 *
 * Las reglas —quién puede, cuándo— están en `src/lib/tucus.ts` y acá se
 * vuelven a aplicar adentro de la transacción, con los datos recién leídos.
 */

type Cliente = Prisma.TransactionClient;

const OPCIONES_DE_TRANSACCION = {
  maxWait: 10_000,
  timeout: 15_000,
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
} as const;

/** ¿Es el error de una restricción `UNIQUE`? */
function esChoqueDeUnicidad(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

// --------------------------------------------------------------------------
// Bienvenida
// --------------------------------------------------------------------------

/**
 * Lo que hay que agregarle al `data` de un `usuario.create` para que la cuenta
 * nazca con su bienvenida: saldo, fecha y el renglón de la libreta, todo en la
 * misma escritura.
 *
 * Es lo que usa el alta por CiDiTuc. Las cuentas que ya existían, o las que se
 * crean por otro camino, la reciben con `otorgarBienvenida` la primera vez que
 * abren «Mis Tucus».
 */
export function bienvenidaAlCrear(ahora: Date) {
  return {
    saldoTucus: TUCUS_DE_BIENVENIDA,
    bienvenidaTucusEn: ahora,
    movimientosDeTucus: {
      create: {
        id: randomUUID(),
        cantidad: TUCUS_DE_BIENVENIDA,
        motivo: "BIENVENIDA",
        creadoEn: ahora,
      },
    },
  } satisfies Partial<Prisma.UsuarioCreateInput>;
}

/**
 * Le da la bienvenida a una cuenta que todavía no la recibió. Devuelve si se
 * dio ahora.
 *
 * El `WHERE "bienvenidaTucusEn" IS NULL` es lo que la hace de una sola vez: si
 * dos pestañas llegan juntas, una actualiza la fila y la otra encuentra la
 * fecha ya puesta y no hace nada.
 */
export async function otorgarBienvenida(
  usuario: { id: string; rol: Parameters<typeof correspondeBienvenida>[0] },
  ahora: Date,
): Promise<boolean> {
  if (!correspondeBienvenida(usuario.rol)) return false;

  return prisma.$transaction(async (tx) => {
    const marcada = await tx.usuario.updateMany({
      where: { id: usuario.id, bienvenidaTucusEn: null },
      data: {
        bienvenidaTucusEn: ahora,
        saldoTucus: { increment: TUCUS_DE_BIENVENIDA },
      },
    });
    if (marcada.count !== 1) return false;

    await tx.movimientoDeTucus.create({
      data: {
        id: randomUUID(),
        usuarioId: usuario.id,
        cantidad: TUCUS_DE_BIENVENIDA,
        motivo: "BIENVENIDA",
        creadoEn: ahora,
      },
    });
    return true;
  }, OPCIONES_DE_TRANSACCION);
}

// --------------------------------------------------------------------------
// Vecino: la libreta
// --------------------------------------------------------------------------

/** Cuántos renglones de la libreta se muestran. */
export const MAXIMO_DE_MOVIMIENTOS_EN_LISTA = 50;

export interface RenglonDeLibreta {
  id: string;
  cantidad: number;
  motivo: MotivoDeTucus;
  /** El nombre del local, en los renglones de una visita. */
  local: string | null;
  creadoEn: Date;
}

/** El saldo de una cuenta y sus últimos movimientos, lo último primero. */
export async function libretaDelUsuario(usuarioId: string): Promise<{
  saldo: number;
  movimientos: RenglonDeLibreta[];
}> {
  const [usuario, filas] = await Promise.all([
    prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: { saldoTucus: true },
    }),
    prisma.movimientoDeTucus.findMany({
      where: { usuarioId },
      orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
      take: MAXIMO_DE_MOVIMIENTOS_EN_LISTA,
      select: {
        id: true,
        cantidad: true,
        motivo: true,
        creadoEn: true,
        visita: { select: { comercio: { select: { nombre: true } } } },
      },
    }),
  ]);

  return {
    saldo: usuario.saldoTucus,
    movimientos: filas.map(({ visita, ...fila }) => ({
      ...fila,
      local: visita?.comercio.nombre ?? null,
    })),
  };
}

// --------------------------------------------------------------------------
// Vecino: «Mi QR»
// --------------------------------------------------------------------------

export interface PaseDelVecino {
  codigo: string;
  codigoCorto: string;
  expiraEn: Date;
}

const PASE = { codigo: true, codigoCorto: true, expiraEn: true } as const;

/** Intentos de generar un código corto que no choque con otro pase vivo. */
const INTENTOS_DE_CODIGO = 5;

/**
 * El pase vigente de la persona; si no tiene, o venció, uno nuevo.
 *
 * Con `nuevo: true` genera otro aunque el actual siga vigente: es el botón
 * «Generar otro QR», para quien cree que alguien le vio el código.
 *
 * Hay un solo pase por cuenta, así que generar uno pisa el anterior: el QR
 * viejo deja de servir en el acto.
 */
export async function paseDelUsuario(
  usuarioId: string,
  ahora: Date,
  { nuevo = false }: { nuevo?: boolean } = {},
): Promise<PaseDelVecino> {
  if (!nuevo) {
    const actual = await prisma.paseDeVisita.findUnique({
      where: { usuarioId },
      select: PASE,
    });
    if (actual && paseVigente(actual, ahora)) return actual;
  }

  for (let intento = 1; ; intento++) {
    const datos = {
      codigo: generarCodigo(),
      codigoCorto: generarCodigoCorto(),
      expiraEn: vencimientoDelPase(ahora),
    };
    try {
      return await prisma.paseDeVisita.upsert({
        where: { usuarioId },
        create: { usuarioId, ...datos },
        update: datos,
        select: PASE,
      });
    } catch (error) {
      // El código corto ya es de otro pase: se sortea otro. El largo no choca
      // nunca (256 bits al azar).
      if (!esChoqueDeUnicidad(error) || intento >= INTENTOS_DE_CODIGO) throw error;
    }
  }
}

// --------------------------------------------------------------------------
// Comercio: encontrar al vecino
// --------------------------------------------------------------------------

/**
 * El código largo del pase que corresponde a un código corto tipeado, si está
 * vigente; si no, `null`.
 *
 * Lo que se devuelve es el código largo y no el usuario: la pantalla del
 * mostrador trabaja siempre con el pase, que vence, y nunca con la cuenta, que
 * no vence. Así nadie puede sumarle visitas a un vecino conocido sin que el
 * vecino tenga el QR abierto.
 */
export async function buscarPasePorCodigoCorto(
  codigoCorto: string,
  ahora: Date,
): Promise<string | null> {
  const pase = await prisma.paseDeVisita.findFirst({
    where: { codigoCorto, expiraEn: { gt: ahora } },
    select: { codigo: true },
  });
  return pase?.codigo ?? null;
}

/** Lo que el mostrador ve de un vecino: el nombre de pila y nada más. */
export interface VisitaEnMostrador {
  vecino: { nombre: string };
  /** Si se puede sumar ahora, o por qué no. */
  veredicto: VeredictoDeVisita;
  /** Cuándo vence el pase, para la cuenta regresiva. */
  expiraEn: Date;
}

/** El pase, con lo que hace falta para decidir. */
async function paseConVecino(codigo: string, cliente: Cliente | typeof prisma) {
  return cliente.paseDeVisita.findUnique({
    where: { codigo },
    select: {
      expiraEn: true,
      usuario: { select: { id: true, nombre: true, rol: true, email: true } },
    },
  });
}

/** Los dos números del día que la regla necesita. */
async function visitasDelDia(
  cliente: Cliente | typeof prisma,
  usuarioId: string,
  comercioId: string,
  dia: Date,
): Promise<{ yaSumadaHoy: boolean; visitasDeHoy: number }> {
  const [aca, deHoy] = await Promise.all([
    cliente.visita.count({ where: { usuarioId, comercioId, dia } }),
    cliente.visita.count({ where: { usuarioId, dia, anuladaEn: null } }),
  ]);
  return { yaSumadaHoy: aca > 0, visitasDeHoy: deHoy };
}

/**
 * Lo que la pantalla del mostrador muestra al escanear un QR: de quién es y si
 * se le puede sumar la visita. `null` si el código no es de ningún pase.
 *
 * `codigo` tiene que venir validado con `esCodigo`.
 */
export async function visitaEnMostrador({
  codigo,
  comercio,
  comercianteId,
  ahora,
}: {
  codigo: string;
  comercio: { id: string; estado: "PENDIENTE" | "APROBADO" | "RECHAZADO"; esEjemplo: boolean };
  comercianteId: string;
  ahora: Date;
}): Promise<VisitaEnMostrador | null> {
  const pase = await paseConVecino(codigo, prisma);
  if (!pase) return null;

  const { usuario } = pase;
  const delDia = await visitasDelDia(
    prisma,
    usuario.id,
    comercio.id,
    diaEnTucuman(ahora),
  );

  return {
    vecino: { nombre: nombreDePila(usuario.nombre) },
    expiraEn: pase.expiraEn,
    veredicto: puedeSumarVisita(
      {
        comerciante: { usuarioId: comercianteId },
        comercio,
        vecino: {
          id: usuario.id,
          rol: usuario.rol,
          esDemo: esCorreoDeDemo(usuario.email),
        },
        pase,
        ...delDia,
      },
      ahora,
    ),
  };
}

// --------------------------------------------------------------------------
// Comercio: sumar la visita
// --------------------------------------------------------------------------

export type ResultadoDeVisita =
  | { ok: true; tucus: number; nombre: string }
  | { ok: false; motivo: MotivoDeNoSumar | "no-encontrado" };

/** Un paso no se cumplió: se deshace todo. */
class VisitaRechazada extends Error {
  constructor(readonly motivo: MotivoDeNoSumar) {
    super(`visita rechazada: ${motivo}`);
    this.name = "VisitaRechazada";
  }
}

/**
 * Suma la visita del dueño del pase en este local, y sus Tucus.
 *
 * Todo adentro de una transacción, con los datos leídos ahí mismo:
 *
 *  1. Un candado por vecino y día (`pg_advisory_xact_lock`): dos mostradores
 *     de locales distintos escaneando a la misma persona a la vez van en fila,
 *     y el tope de visitas por día se cuenta sin carreras.
 *  2. La regla completa (`puedeSumarVisita`) contra lo recién leído: el local
 *     sigue aprobado, el pase sigue vigente, no sumó acá hoy, no llegó al tope.
 *  3. La visita, el renglón de la libreta y el saldo, juntos.
 *
 * La unicidad (vecino, local, día) la vuelve a garantizar la base: si igual
 * chocara, es «ya sumada».
 */
export async function registrarVisita({
  codigo,
  comercioId,
  comercianteId,
  ahora,
}: {
  codigo: string;
  comercioId: string;
  comercianteId: string;
  ahora: Date;
}): Promise<ResultadoDeVisita> {
  const dia = diaEnTucuman(ahora);

  try {
    return await prisma.$transaction(async (tx) => {
      const pase = await paseConVecino(codigo, tx);
      if (!pase) return { ok: false, motivo: "no-encontrado" } as const;
      const { usuario } = pase;

      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`visita:${usuario.id}:${dia.toISOString()}`}, 0))`;

      const comercio = await tx.comercio.findUniqueOrThrow({
        where: { id: comercioId },
        select: { estado: true, esEjemplo: true },
      });
      const delDia = await visitasDelDia(tx, usuario.id, comercioId, dia);

      const veredicto = puedeSumarVisita(
        {
          comerciante: { usuarioId: comercianteId },
          comercio,
          vecino: {
            id: usuario.id,
            rol: usuario.rol,
            esDemo: esCorreoDeDemo(usuario.email),
          },
          pase,
          ...delDia,
        },
        ahora,
      );
      if (!veredicto.ok) throw new VisitaRechazada(veredicto.motivo);

      const visitaId = randomUUID();
      await tx.visita.create({
        data: {
          id: visitaId,
          usuarioId: usuario.id,
          comercioId,
          dia,
          tucus: TUCUS_POR_VISITA,
          confirmadaPorId: comercianteId,
          creadoEn: ahora,
        },
      });
      await tx.movimientoDeTucus.create({
        data: {
          id: randomUUID(),
          usuarioId: usuario.id,
          cantidad: TUCUS_POR_VISITA,
          motivo: "VISITA",
          visitaId,
          creadoEn: ahora,
        },
      });
      await tx.usuario.update({
        where: { id: usuario.id },
        data: { saldoTucus: { increment: TUCUS_POR_VISITA } },
      });

      return {
        ok: true,
        tucus: TUCUS_POR_VISITA,
        nombre: nombreDePila(usuario.nombre),
      } as const;
    }, OPCIONES_DE_TRANSACCION);
  } catch (error) {
    if (error instanceof VisitaRechazada) return { ok: false, motivo: error.motivo };
    if (esChoqueDeUnicidad(error)) return { ok: false, motivo: "ya-sumada" };
    throw error;
  }
}

// --------------------------------------------------------------------------
// Comercio: las visitas del día y la anulación
// --------------------------------------------------------------------------

export interface VisitaDelDia {
  id: string;
  /** Nombre de pila del vecino. */
  nombre: string;
  tucus: number;
  creadoEn: Date;
  anuladaEn: Date | null;
  /** ¿Todavía se puede anular? */
  anulable: boolean;
}

/** Las visitas que este local sumó en las últimas 24 horas, lo último primero. */
export async function visitasRecientesDelComercio(
  comercioId: string,
  ahora: Date,
): Promise<VisitaDelDia[]> {
  const filas = await prisma.visita.findMany({
    where: {
      comercioId,
      creadoEn: { gte: new Date(ahora.getTime() - PLAZO_DE_ANULACION_DE_VISITA) },
    },
    orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
    take: 100,
    select: {
      id: true,
      tucus: true,
      creadoEn: true,
      anuladaEn: true,
      usuario: { select: { nombre: true } },
    },
  });

  return filas.map(({ usuario, ...fila }) => ({
    ...fila,
    nombre: nombreDePila(usuario.nombre),
    anulable: puedeAnularVisita(fila, ahora).ok,
  }));
}

export type ResultadoDeAnulacionDeVisita =
  | { ok: true }
  | { ok: false; motivo: MotivoDeNoAnularVisita | "no-encontrada" | "ya-gastados" };

/**
 * Deshace una visita que este local confirmó, dentro de las 24 horas, y le
 * descuenta al vecino los Tucus que le dio.
 *
 * El descuento va con `WHERE "saldoTucus" >= tucus`: si el vecino ya los gastó,
 * no se anula (el saldo nunca queda negativo). En la etapa 1 todavía no se
 * gastan, así que no pasa; cuando se puedan gastar, va a ser el caso raro.
 */
export async function registrarAnulacionDeVisita({
  visitaId,
  comercioId,
  usuarioId,
  ahora,
}: {
  visitaId: string;
  comercioId: string;
  /** Quién anula. Queda en `anuladaPorId`. */
  usuarioId: string;
  ahora: Date;
}): Promise<ResultadoDeAnulacionDeVisita> {
  if (!esUuid(visitaId)) return { ok: false, motivo: "no-encontrada" };
  const id = visitaId.toLowerCase();

  const visita = await prisma.visita.findFirst({
    where: { id, comercioId },
    select: { usuarioId: true, tucus: true, creadoEn: true, anuladaEn: true },
  });
  if (!visita) return { ok: false, motivo: "no-encontrada" };

  const previo = puedeAnularVisita(visita, ahora);
  if (!previo.ok) return previo;

  return prisma.$transaction(async (tx) => {
    const marcada = await tx.visita.updateMany({
      where: {
        id,
        comercioId,
        anuladaEn: null,
        creadoEn: { gte: new Date(ahora.getTime() - PLAZO_DE_ANULACION_DE_VISITA) },
      },
      data: { anuladaEn: ahora, anuladaPorId: usuarioId },
    });
    if (marcada.count !== 1) return { ok: false, motivo: "ya-anulada" } as const;

    const descontado = await tx.usuario.updateMany({
      where: { id: visita.usuarioId, saldoTucus: { gte: visita.tucus } },
      data: { saldoTucus: { decrement: visita.tucus } },
    });
    if (descontado.count !== 1) {
      // Deshace la marca: sin descuento no hay anulación.
      throw new SinSaldoParaAnular();
    }

    await tx.movimientoDeTucus.create({
      data: {
        id: randomUUID(),
        usuarioId: visita.usuarioId,
        cantidad: -visita.tucus,
        motivo: "ANULACION_DE_VISITA",
        visitaId: id,
        creadoEn: ahora,
      },
    });
    return { ok: true } as const;
  }, OPCIONES_DE_TRANSACCION).catch((error: unknown) => {
    if (error instanceof SinSaldoParaAnular) {
      return { ok: false, motivo: "ya-gastados" } as const;
    }
    throw error;
  });
}

class SinSaldoParaAnular extends Error {
  constructor() {
    super("el vecino ya gastó esos Tucus");
    this.name = "SinSaldoParaAnular";
  }
}
