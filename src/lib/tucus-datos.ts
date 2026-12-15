import { randomUUID } from "node:crypto";

import { Prisma, type MotivoDeTucus } from "@prisma/client";

import { generarCodigo, generarCodigoCorto, nombreDePila } from "@/lib/canjes";
import { prisma } from "@/lib/db";
import { esCorreoDeDemo } from "@/lib/demo-cuentas";
import { esUuid } from "@/lib/filtros-publicos";
import {
  claveDeLibreta,
  HUELLA_INICIAL,
  huellaDeRenglon,
} from "@/lib/tucus-huella";
import {
  correspondeBienvenida,
  diaEnTucuman,
  disponibleDesde,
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
 *
 * **Todo renglón nuevo pasa por `anotarMovimiento`** (salvo el de la cuenta
 * que nace, en `bienvenidaAlCrear`): es lo que lo numera, le pone la huella
 * encadenada y mueve el saldo. Escribir en `movimientos_de_tucus` por otro
 * lado rompe la cadena, y la auditoría lo va a marcar.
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

/** El saldo no alcanza para un descuento que no puede dejarlo negativo. */
export class SaldoInsuficiente extends Error {
  constructor() {
    super("el saldo no alcanza");
    this.name = "SaldoInsuficiente";
  }
}

/**
 * Agrega un renglón a la libreta de una cuenta y mueve su saldo. Va siempre
 * adentro de una transacción.
 *
 *  1. Bloquea la fila de la cuenta (`FOR UPDATE`): dos movimientos de la misma
 *     persona van en fila, y cada uno ve el último renglón del anterior.
 *  2. Toma el último renglón, numera el nuevo y calcula su huella encadenada.
 *  3. Con `sinNegativo`, si el saldo no alcanza lanza `SaldoInsuficiente` (y
 *     la transacción entera se deshace).
 *
 * La unicidad (cuenta, número) la vuelve a garantizar la base.
 */
async function anotarMovimiento(
  tx: Cliente,
  {
    usuarioId,
    cantidad,
    motivo,
    visita,
    ahora,
    sinNegativo = false,
  }: {
    usuarioId: string;
    cantidad: number;
    motivo: MotivoDeTucus;
    /** La visita del renglón, con desde cuándo se podían gastar sus Tucus. */
    visita?: { id: string; disponibleDesde: Date } | null;
    ahora: Date;
    sinNegativo?: boolean;
  },
): Promise<void> {
  const [cuenta] = await tx.$queryRaw<{ saldoTucus: number }[]>`
    SELECT "saldoTucus" FROM "usuarios" WHERE "id" = ${usuarioId}::uuid FOR UPDATE`;
  if (!cuenta) throw new Error("La cuenta no existe.");
  if (sinNegativo && cuenta.saldoTucus + cantidad < 0) throw new SaldoInsuficiente();

  const ultimo = await tx.movimientoDeTucus.findFirst({
    where: { usuarioId },
    orderBy: { numero: "desc" },
    select: { numero: true, huella: true },
  });

  const renglon = {
    usuarioId,
    numero: (ultimo?.numero ?? 0) + 1,
    cantidad,
    motivo,
    visitaId: visita?.id ?? null,
    creadoEn: ahora,
    disponibleDesde: disponibleDesde(motivo, ahora, visita),
  };

  await tx.movimientoDeTucus.create({
    data: {
      id: randomUUID(),
      ...renglon,
      huella: huellaDeRenglon(renglon, ultimo?.huella ?? HUELLA_INICIAL, claveDeLibreta()),
    },
    select: { id: true },
  });
  await tx.usuario.update({
    where: { id: usuarioId },
    data: { saldoTucus: { increment: cantidad } },
    select: { id: true },
  });
}

/** Desde cuándo se pueden gastar los Tucus de una visita (su renglón). */
async function maduracionDeLaVisita(tx: Cliente, visitaId: string): Promise<Date> {
  const renglon = await tx.movimientoDeTucus.findFirst({
    where: { visitaId, motivo: "VISITA" },
    select: { disponibleDesde: true },
  });
  return renglon?.disponibleDesde ?? new Date(0);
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
 *
 * Es el único renglón que no pasa por `anotarMovimiento`: la cuenta todavía
 * no existe, así que no hay fila que bloquear ni renglón anterior. Es el
 * número 1, encadenado a la huella inicial; por eso necesita el id de la
 * cuenta que se va a crear.
 */
export function bienvenidaAlCrear(usuarioId: string, ahora: Date) {
  const renglon = {
    usuarioId,
    numero: 1,
    cantidad: TUCUS_DE_BIENVENIDA,
    motivo: "BIENVENIDA" as const,
    visitaId: null,
    creadoEn: ahora,
    disponibleDesde: disponibleDesde("BIENVENIDA", ahora),
  };
  return {
    saldoTucus: TUCUS_DE_BIENVENIDA,
    bienvenidaTucusEn: ahora,
    movimientosDeTucus: {
      create: {
        id: randomUUID(),
        numero: renglon.numero,
        cantidad: renglon.cantidad,
        motivo: renglon.motivo,
        creadoEn: ahora,
        disponibleDesde: renglon.disponibleDesde,
        huella: huellaDeRenglon(renglon, HUELLA_INICIAL, claveDeLibreta()),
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
      data: { bienvenidaTucusEn: ahora },
    });
    if (marcada.count !== 1) return false;

    await anotarMovimiento(tx, {
      usuarioId: usuario.id,
      cantidad: TUCUS_DE_BIENVENIDA,
      motivo: "BIENVENIDA",
      ahora,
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

/**
 * El saldo de una cuenta, lo que puede gastar ya, si está en revisión y sus
 * últimos movimientos, lo último primero.
 */
export async function libretaDelUsuario(
  usuarioId: string,
  ahora: Date,
): Promise<{
  saldo: number;
  disponibles: number;
  congelada: boolean;
  movimientos: RenglonDeLibreta[];
}> {
  const [usuario, maduros, filas] = await Promise.all([
    prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: { saldoTucus: true, tucusCongeladosEn: true },
    }),
    prisma.movimientoDeTucus.aggregate({
      where: { usuarioId, disponibleDesde: { lte: ahora } },
      _sum: { cantidad: true },
    }),
    prisma.movimientoDeTucus.findMany({
      where: { usuarioId },
      orderBy: { numero: "desc" },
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
    disponibles: maduros._sum.cantidad ?? 0,
    congelada: usuario.tucusCongeladosEn !== null,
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
      usuario: {
        select: { id: true, nombre: true, rol: true, email: true, tucusCongeladosEn: true },
      },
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
  comercio: {
    id: string;
    estado: "PENDIENTE" | "APROBADO" | "RECHAZADO";
    esEjemplo: boolean;
    visitasBloqueadas: boolean;
  };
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
          congelado: usuario.tucusCongeladosEn !== null,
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
        select: { estado: true, esEjemplo: true, visitasBloqueadas: true },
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
            congelado: usuario.tucusCongeladosEn !== null,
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
      await anotarMovimiento(tx, {
        usuarioId: usuario.id,
        cantidad: TUCUS_POR_VISITA,
        motivo: "VISITA",
        visita: { id: visitaId, disponibleDesde: ahora },
        ahora,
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

    // Sin saldo no hay anulación: `SaldoInsuficiente` deshace también la
    // marca de arriba.
    await anotarMovimiento(tx, {
      usuarioId: visita.usuarioId,
      cantidad: -visita.tucus,
      motivo: "ANULACION_DE_VISITA",
      visita: { id, disponibleDesde: await maduracionDeLaVisita(tx, id) },
      ahora,
      sinNegativo: true,
    });
    return { ok: true } as const;
  }, OPCIONES_DE_TRANSACCION).catch((error: unknown) => {
    if (error instanceof SaldoInsuficiente) {
      return { ok: false, motivo: "ya-gastados" } as const;
    }
    throw error;
  });
}

// --------------------------------------------------------------------------
// Municipalidad: revertir una visita
// --------------------------------------------------------------------------

/**
 * La Municipalidad deshace una visita al auditar y le quita al vecino los
 * Tucus que le dio. Lo registra en `RegistroDeAdmin`, con el motivo.
 *
 * A diferencia de la anulación del local, no tiene plazo y **puede dejar el
 * saldo en negativo**: si esos Tucus ya se gastaron, la cuenta queda debiendo
 * y lo que gane después lo va cubriendo. Los Tucus fabricados no se quedan
 * en ningún lado.
 *
 * `soloDeEjemplo`: el administrador de demostración sólo revierte visitas en
 * locales de ejemplo. Se verifica contra la base.
 */
export async function revertirVisitaMunicipal({
  visitaId,
  adminId,
  motivo,
  soloDeEjemplo,
  ahora,
}: {
  visitaId: string;
  adminId: string;
  motivo: string;
  soloDeEjemplo: boolean;
  ahora: Date;
}): Promise<
  | { ok: true; usuarioId: string; comercioId: string }
  | { ok: false; motivo: "no-encontrada" | "ya-anulada" | "no-permitido" }
> {
  if (!esUuid(visitaId)) return { ok: false, motivo: "no-encontrada" };
  const id = visitaId.toLowerCase();

  return prisma.$transaction(async (tx) => {
    const visita = await tx.visita.findUnique({
      where: { id },
      select: {
        usuarioId: true,
        comercioId: true,
        tucus: true,
        anuladaEn: true,
        comercio: { select: { esEjemplo: true } },
      },
    });
    if (!visita) return { ok: false, motivo: "no-encontrada" } as const;
    if (soloDeEjemplo && !visita.comercio.esEjemplo) {
      return { ok: false, motivo: "no-permitido" } as const;
    }

    const marcada = await tx.visita.updateMany({
      where: { id, anuladaEn: null },
      data: { anuladaEn: ahora, anuladaPorId: adminId },
    });
    if (marcada.count !== 1) return { ok: false, motivo: "ya-anulada" } as const;

    await anotarMovimiento(tx, {
      usuarioId: visita.usuarioId,
      cantidad: -visita.tucus,
      motivo: "REVERSION_MUNICIPAL",
      visita: { id, disponibleDesde: await maduracionDeLaVisita(tx, id) },
      ahora,
    });
    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId,
        accion: "REVERTIR_VISITA",
        usuarioId: visita.usuarioId,
        comercioId: visita.comercioId,
        visitaId: id,
        motivo,
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return { ok: true, usuarioId: visita.usuarioId, comercioId: visita.comercioId } as const;
  }, OPCIONES_DE_TRANSACCION);
}

// --------------------------------------------------------------------------
// Municipalidad: congelar una cuenta, bloquear un local
// --------------------------------------------------------------------------

/**
 * Congela o descongela los Tucus de una cuenta, y lo registra. Congelada, la
 * cuenta no suma visitas y —cuando se puedan gastar— no los gasta.
 *
 * `soloFicticias`: el administrador de demostración sólo congela cuentas de
 * ejemplo (correo `.invalid`). Se verifica contra la base.
 */
export async function cambiarCongelamiento({
  usuarioId,
  congelar,
  motivo,
  adminId,
  soloFicticias,
  ahora,
}: {
  usuarioId: string;
  congelar: boolean;
  /** Ya validado. Sólo se usa al congelar. */
  motivo: string | null;
  adminId: string;
  soloFicticias: boolean;
  ahora: Date;
}): Promise<{ ok: true } | { ok: false; motivo: "no-encontrada" | "cambio" | "no-permitido" }> {
  if (!esUuid(usuarioId)) return { ok: false, motivo: "no-encontrada" };
  const id = usuarioId.toLowerCase();

  return prisma.$transaction(async (tx) => {
    const cuenta = await tx.usuario.findUnique({
      where: { id },
      select: { rol: true, email: true },
    });
    if (!cuenta || cuenta.rol === "ADMIN") return { ok: false, motivo: "no-encontrada" } as const;
    if (soloFicticias && !cuenta.email.trim().toLowerCase().endsWith(".invalid")) {
      return { ok: false, motivo: "no-permitido" } as const;
    }

    const { count } = await tx.usuario.updateMany({
      where: { id, tucusCongeladosEn: congelar ? null : { not: null } },
      data: { tucusCongeladosEn: congelar ? ahora : null },
    });
    if (count !== 1) return { ok: false, motivo: "cambio" } as const;

    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId,
        accion: congelar ? "CONGELAR_TUCUS" : "DESCONGELAR_TUCUS",
        usuarioId: id,
        motivo: congelar ? motivo : null,
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return { ok: true } as const;
  }, OPCIONES_DE_TRANSACCION);
}

/**
 * Le quita (o le devuelve) a un local la posibilidad de sumar visitas, y lo
 * registra. El resto del local sigue igual: el directorio, sus cupones.
 *
 * `soloDeEjemplo`: el administrador de demostración sólo bloquea locales de
 * ejemplo.
 */
export async function cambiarBloqueoDeVisitas({
  comercioId,
  bloquear,
  motivo,
  adminId,
  soloDeEjemplo,
  ahora,
}: {
  comercioId: string;
  bloquear: boolean;
  /** Ya validado. Sólo se usa al bloquear. */
  motivo: string | null;
  adminId: string;
  soloDeEjemplo: boolean;
  ahora: Date;
}): Promise<{ ok: true } | { ok: false; motivo: "no-encontrado" | "cambio" | "no-permitido" }> {
  if (!esUuid(comercioId)) return { ok: false, motivo: "no-encontrado" };
  const id = comercioId.toLowerCase();

  return prisma.$transaction(async (tx) => {
    const comercio = await tx.comercio.findUnique({
      where: { id },
      select: { esEjemplo: true },
    });
    if (!comercio) return { ok: false, motivo: "no-encontrado" } as const;
    if (soloDeEjemplo && !comercio.esEjemplo) return { ok: false, motivo: "no-permitido" } as const;

    const { count } = await tx.comercio.updateMany({
      where: { id, visitasBloqueadas: !bloquear },
      data: { visitasBloqueadas: bloquear },
    });
    if (count !== 1) return { ok: false, motivo: "cambio" } as const;

    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId,
        accion: bloquear ? "BLOQUEAR_VISITAS" : "DESBLOQUEAR_VISITAS",
        comercioId: id,
        motivo: bloquear ? motivo : null,
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return { ok: true } as const;
  }, OPCIONES_DE_TRANSACCION);
}
