import { randomUUID } from "node:crypto";

import { Prisma, type MotivoDeTucus } from "@prisma/client";

import { esCuentaFicticia } from "@/lib/admin-reglas";
import { esCodigo, generarCodigo, nombreDePila } from "@/lib/canjes";
import { prisma } from "@/lib/db";
import { esUuid } from "@/lib/filtros-publicos";
import { urlPublica } from "@/lib/media";
import type { DatosDelLocalParaMigue } from "@/lib/migue";
import { claveDeLibreta, HUELLA_INICIAL, huellaDeRenglon } from "@/lib/tucus-huella";
import {
  diaEnTucuman,
  DURACION_EN_CAJA,
  cargaEnCaja,
  type CargaEnCaja,
  enCaja,
  puedeAnularCarga,
  puedeCargar,
  REGLA_INICIAL,
  tucusPorCompra,
  validarImporte,
  validarRegla,
  PLAZO_DE_ANULACION_DE_CARGA,
  type MotivoDeNoAnularCarga,
  type MotivoDeNoCargar,
  type ProblemaDeImporte,
  type ProblemaDeRegla,
  type ReglaDelLocal,
  type VeredictoDeCarga,
} from "@/lib/tucus";

/**
 * Las escrituras y lecturas de los Tucus, los puntos de cada local.
 *
 * La regla de oro: **los saldos y la libreta se mueven juntos**. Toda escritura
 * que cambia `Usuario.saldoTucus` o un `SaldoDeTucus` agrega su
 * `MovimientoDeTucus` en la misma transacción, y ninguna otra parte de la
 * aplicación toca esas columnas. Así la libreta y los saldos nunca divergen, y
 * se puede auditar cualquier cuenta renglón por renglón y local por local.
 *
 * Las reglas —quién puede, cuánto— están en `src/lib/tucus.ts` y acá se
 * vuelven a aplicar adentro de la transacción, con los datos recién leídos.
 *
 * **Todo renglón nuevo pasa por `anotarMovimiento`**: es lo que lo numera, le
 * pone la huella encadenada y mueve los dos saldos.
 */

type Cliente = Prisma.TransactionClient;

const OPCIONES_DE_TRANSACCION = {
  maxWait: 10_000,
  timeout: 15_000,
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
} as const;

/** ¿Es el error de una restricción `UNIQUE`? Con `campo`, de esa en particular. */
function esChoqueDeUnicidad(error: unknown, campo?: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
    return false;
  }
  if (!campo) return true;
  const objetivo = (error.meta as { target?: unknown } | undefined)?.target;
  return Array.isArray(objetivo)
    ? objetivo.includes(campo)
    : typeof objetivo === "string" && objetivo.includes(campo);
}

/** El saldo en el local no alcanza para un descuento que no puede dejarlo negativo. */
export class SaldoInsuficiente extends Error {
  constructor() {
    super("el saldo no alcanza");
    this.name = "SaldoInsuficiente";
  }
}

/** «Agustín B.»: lo que la caja ve de un cliente. Ni el apellido entero ni más. */
export function nombreEnCaja(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  const pila = nombreDePila(nombre);
  const ultimo = partes.length > 1 ? partes[partes.length - 1] : undefined;
  return ultimo ? `${pila} ${ultimo.charAt(0).toUpperCase()}.` : pila;
}

/** Bloquea la fila de la cuenta hasta el final de la transacción. */
async function bloquearCuenta(tx: Cliente, usuarioId: string): Promise<boolean> {
  const filas = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "usuarios" WHERE "id" = ${usuarioId}::uuid FOR UPDATE`;
  return filas.length === 1;
}

/** El saldo de una cuenta en un local (0 si nunca tuvo). */
async function saldoEnLocal(
  cliente: Cliente | typeof prisma,
  usuarioId: string,
  comercioId: string,
): Promise<number> {
  const fila = await cliente.saldoDeTucus.findUnique({
    where: { usuarioId_comercioId: { usuarioId, comercioId } },
    select: { saldo: true },
  });
  return fila?.saldo ?? 0;
}

/**
 * Agrega un renglón a la libreta de una cuenta y mueve sus dos saldos: el
 * total y el del local. Va siempre adentro de una transacción.
 *
 *  1. Bloquea la fila de la cuenta (`FOR UPDATE`): dos movimientos de la misma
 *     persona van en fila, y cada uno ve el último renglón del anterior.
 *  2. Toma el último renglón, numera el nuevo y calcula su huella encadenada.
 *  3. Con `sinNegativo`, si el saldo en el local no alcanza lanza
 *     `SaldoInsuficiente` (y la transacción entera se deshace).
 *
 * Devuelve el saldo en el local antes y después.
 */
async function anotarMovimiento(
  tx: Cliente,
  {
    usuarioId,
    comercioId,
    cantidad,
    motivo,
    visitaId = null,
    compraId = null,
    canjeId = null,
    ahora,
    sinNegativo = false,
  }: {
    usuarioId: string;
    comercioId: string;
    cantidad: number;
    motivo: MotivoDeTucus;
    visitaId?: string | null;
    compraId?: string | null;
    canjeId?: string | null;
    ahora: Date;
    sinNegativo?: boolean;
  },
): Promise<{ antes: number; despues: number }> {
  if (!(await bloquearCuenta(tx, usuarioId))) throw new Error("La cuenta no existe.");

  const antes = await saldoEnLocal(tx, usuarioId, comercioId);
  const despues = antes + cantidad;
  if (sinNegativo && despues < 0) throw new SaldoInsuficiente();

  const ultimo = await tx.movimientoDeTucus.findFirst({
    where: { usuarioId },
    orderBy: { numero: "desc" },
    select: { numero: true, huella: true },
  });

  const renglon = {
    usuarioId,
    numero: (ultimo?.numero ?? 0) + 1,
    comercioId,
    cantidad,
    motivo,
    visitaId,
    compraId,
    canjeId,
    saldoEnLocal: despues,
    creadoEn: ahora,
    disponibleDesde: ahora,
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
  await tx.saldoDeTucus.upsert({
    where: { usuarioId_comercioId: { usuarioId, comercioId } },
    create: { usuarioId, comercioId, saldo: cantidad },
    update: { saldo: { increment: cantidad } },
    select: { saldo: true },
  });
  return { antes, despues };
}

// --------------------------------------------------------------------------
// Cupones pagados con Tucus
// --------------------------------------------------------------------------

/**
 * Cobra un cupón con precio: descuenta los Tucus del saldo del vecino en el
 * local. Lo llama `registrarConfirmacion` adentro de su transacción, después de
 * marcar el canje y contar el cupo: si el saldo no alcanza lanza
 * `SaldoInsuficiente` y se deshace la confirmación entera.
 */
export async function cobrarCanje(
  tx: Cliente,
  datos: { usuarioId: string; comercioId: string; canjeId: string; tucus: number; ahora: Date },
): Promise<void> {
  if (!Number.isInteger(datos.tucus) || datos.tucus <= 0) throw new Error("Precio inválido.");
  await anotarMovimiento(tx, {
    usuarioId: datos.usuarioId,
    comercioId: datos.comercioId,
    cantidad: -datos.tucus,
    motivo: "CANJE_DE_CUPON",
    canjeId: datos.canjeId,
    ahora: datos.ahora,
    sinNegativo: true,
  });
}

/**
 * Devuelve lo que se cobró por un canje que el local anuló. Lee el renglón del
 * cobro —no el precio del cupón, que pudo cambiar— y no hace nada si el canje
 * era de regalo o si ya se devolvió.
 */
export async function devolverCanje(
  tx: Cliente,
  datos: { canjeId: string; ahora: Date },
): Promise<void> {
  const renglones = await tx.movimientoDeTucus.findMany({
    where: { canjeId: datos.canjeId },
    select: { usuarioId: true, comercioId: true, cantidad: true, motivo: true },
  });
  const cobro = renglones.find((renglon) => renglon.motivo === "CANJE_DE_CUPON");
  const yaDevuelto = renglones.some((renglon) => renglon.motivo === "ANULACION_DE_CANJE");
  if (!cobro || yaDevuelto || cobro.comercioId === null) return;
  await anotarMovimiento(tx, {
    usuarioId: cobro.usuarioId,
    comercioId: cobro.comercioId,
    cantidad: -cobro.cantidad,
    motivo: "ANULACION_DE_CANJE",
    canjeId: datos.canjeId,
    ahora: datos.ahora,
  });
}

/** El saldo de una cuenta en un local, para mostrar o decidir fuera de una transacción. */
export async function saldoDelVecinoEnLocal(usuarioId: string, comercioId: string): Promise<number> {
  return saldoEnLocal(prisma, usuarioId, comercioId);
}

// --------------------------------------------------------------------------
// La regla del local
// --------------------------------------------------------------------------

export interface ReglaVigente extends ReglaDelLocal {
  /** Nulo: el local todavía usa la regla inicial. */
  id: string | null;
  vigenteDesde: Date | null;
}

/** La regla que vale ahora en un local. */
export async function reglaVigente(
  comercioId: string,
  cliente: Cliente | typeof prisma = prisma,
): Promise<ReglaVigente> {
  const regla = await cliente.reglaDeTucus.findFirst({
    where: { comercioId },
    orderBy: [{ vigenteDesde: "desc" }, { id: "desc" }],
    select: { id: true, centavosPorTucu: true, tucusPorVisita: true, vigenteDesde: true },
  });
  return regla ?? { id: null, vigenteDesde: null, ...REGLA_INICIAL };
}

/** Las reglas que tuvo un local, la vigente primero. */
export async function historialDeReglas(comercioId: string) {
  return prisma.reglaDeTucus.findMany({
    where: { comercioId },
    orderBy: [{ vigenteDesde: "desc" }, { id: "desc" }],
    take: 20,
    select: {
      id: true,
      centavosPorTucu: true,
      tucusPorVisita: true,
      vigenteDesde: true,
      creadaPor: { select: { nombre: true } },
    },
  });
}

/** Guarda una regla nueva. Vale para las compras que vienen; las cargadas no cambian. */
export async function guardarRegla({
  comercioId,
  usuarioId,
  regla,
  ahora,
}: {
  comercioId: string;
  usuarioId: string;
  regla: ReglaDelLocal;
  ahora: Date;
}): Promise<{ ok: true } | { ok: false; motivo: ProblemaDeRegla | "sin-cambios" }> {
  const problema = validarRegla(regla);
  if (problema) return { ok: false, motivo: problema };

  const actual = await reglaVigente(comercioId);
  if (
    actual.centavosPorTucu === regla.centavosPorTucu &&
    actual.tucusPorVisita === regla.tucusPorVisita
  ) {
    return { ok: false, motivo: "sin-cambios" };
  }

  await prisma.reglaDeTucus.create({
    data: {
      id: randomUUID(),
      comercioId,
      centavosPorTucu: regla.centavosPorTucu,
      tucusPorVisita: regla.tucusPorVisita,
      vigenteDesde: ahora,
      creadaPorId: usuarioId,
    },
    select: { id: true },
  });
  return { ok: true };
}

// --------------------------------------------------------------------------
// El QR fijo de la caja
// --------------------------------------------------------------------------

/**
 * El código del QR de la caja de un local; si todavía no tiene, lo genera.
 *
 * El `WHERE "codigoDeCaja" IS NULL` hace que dos pestañas abiertas a la vez no
 * generen dos: la segunda no actualiza nada y lee el de la primera.
 */
export async function codigoDeCajaDelComercio(comercioId: string): Promise<string> {
  await prisma.comercio.updateMany({
    where: { id: comercioId, codigoDeCaja: null },
    data: { codigoDeCaja: generarCodigo() },
  });
  const comercio = await prisma.comercio.findUniqueOrThrow({
    where: { id: comercioId },
    select: { codigoDeCaja: true },
  });
  if (!comercio.codigoDeCaja) throw new Error("El local no tiene código de caja.");
  return comercio.codigoDeCaja;
}

/** Un QR nuevo para la caja: el cartel impreso deja de servir en el acto. */
export async function cambiarCodigoDeCaja(comercioId: string): Promise<void> {
  await prisma.comercio.update({
    where: { id: comercioId },
    data: { codigoDeCaja: generarCodigo() },
    select: { id: true },
  });
}

// --------------------------------------------------------------------------
// Cliente: escanear el QR de la caja
// --------------------------------------------------------------------------

export type ResultadoDeLlegada =
  | { ok: true; comercio: { id: string; nombre: string }; llegadaEn: Date }
  | { ok: false; motivo: "no-encontrado" | "comercio-no-aprobado" | "propio" | "es-admin" };

/**
 * Quien escaneó el QR de una caja queda «en caja» en ese local. Escanear de
 * nuevo renueva la llegada: vuelve a aparecerle al vendedor.
 *
 * `codigo` es lo que vino en la dirección: se valida su forma acá.
 */
export async function registrarLlegada({
  codigo,
  usuario,
  ahora,
}: {
  codigo: string;
  usuario: { id: string; rol: string };
  ahora: Date;
}): Promise<ResultadoDeLlegada> {
  if (!esCodigo(codigo)) return { ok: false, motivo: "no-encontrado" };
  const comercio = await prisma.comercio.findUnique({
    where: { codigoDeCaja: codigo },
    select: { id: true, nombre: true, estado: true, usuarioId: true },
  });
  if (!comercio) return { ok: false, motivo: "no-encontrado" };
  if (comercio.estado !== "APROBADO") return { ok: false, motivo: "comercio-no-aprobado" };
  if (comercio.usuarioId === usuario.id) return { ok: false, motivo: "propio" };
  if (usuario.rol === "ADMIN") return { ok: false, motivo: "es-admin" };

  await prisma.presenciaEnCaja.upsert({
    where: { usuarioId_comercioId: { usuarioId: usuario.id, comercioId: comercio.id } },
    create: { usuarioId: usuario.id, comercioId: comercio.id, llegadaEn: ahora },
    update: { llegadaEn: ahora, atendidaEn: null },
    select: { llegadaEn: true },
  });
  return { ok: true, comercio: { id: comercio.id, nombre: comercio.nombre }, llegadaEn: ahora };
}

export type EstadoEnCaja =
  | { estado: "esperando"; venceEn: Date }
  | { estado: "vencida" }
  | ({ estado: "cargada" } & CargaEnCaja);

/**
 * Lo que ve el cliente mientras espera en la caja: si ya le cargaron algo
 * desde que escaneó, o si se le pasó el tiempo.
 */
export async function estadoEnCaja({
  usuarioId,
  comercioId,
  ahora,
}: {
  usuarioId: string;
  comercioId: string;
  ahora: Date;
}): Promise<EstadoEnCaja> {
  const presencia = await prisma.presenciaEnCaja.findUnique({
    where: { usuarioId_comercioId: { usuarioId, comercioId } },
    select: { llegadaEn: true, atendidaEn: true },
  });
  if (!presencia) return { estado: "vencida" };

  if (presencia.atendidaEn) {
    // La compra y la visita de una misma confirmación son dos renglones.
    const renglones = await prisma.movimientoDeTucus.findMany({
      where: {
        usuarioId,
        comercioId,
        motivo: { in: ["COMPRA", "VISITA"] },
        creadoEn: { gte: presencia.llegadaEn },
      },
      orderBy: { numero: "asc" },
      take: 10,
      select: {
        numero: true,
        cantidad: true,
        motivo: true,
        saldoEnLocal: true,
        compra: { select: { importeCentavos: true } },
      },
    });
    const carga = cargaEnCaja(
      renglones.map(({ compra, ...renglon }) => ({
        ...renglon,
        importeCentavos: compra?.importeCentavos ?? null,
      })),
    );
    if (carga) return { estado: "cargada", ...carga };
  }
  if (!enCaja(presencia, ahora)) return { estado: "vencida" };
  return {
    estado: "esperando",
    venceEn: new Date(presencia.llegadaEn.getTime() + DURACION_EN_CAJA),
  };
}

// --------------------------------------------------------------------------
// Cliente: la billetera
// --------------------------------------------------------------------------

/** Cuántos renglones de la libreta se muestran. */
export const MAXIMO_DE_MOVIMIENTOS_EN_LISTA = 50;

export interface RenglonDeLibreta {
  id: string;
  numero: number;
  cantidad: number;
  motivo: MotivoDeTucus;
  comercioId: string | null;
  /** El nombre del local. */
  local: string | null;
  importeCentavos: number | null;
  saldoEnLocal: number | null;
  creadoEn: Date;
}

const RENGLON = {
  id: true,
  numero: true,
  cantidad: true,
  motivo: true,
  comercioId: true,
  saldoEnLocal: true,
  creadoEn: true,
  comercio: { select: { nombre: true } },
  compra: { select: { importeCentavos: true } },
} as const;

function aRenglon(fila: Prisma.MovimientoDeTucusGetPayload<{ select: typeof RENGLON }>): RenglonDeLibreta {
  const { comercio, compra, ...resto } = fila;
  return {
    ...resto,
    local: comercio?.nombre ?? null,
    importeCentavos: compra?.importeCentavos ?? null,
  };
}

export interface SaldoEnUnLocal {
  comercioId: string;
  nombre: string;
  saldo: number;
  /** Su foto de portada, si está aprobado y cargó una. */
  foto: string | null;
}

export interface Billetera {
  /** La suma de los saldos de cada local. Informativo: no se usa en ningún lado. */
  total: number;
  locales: SaldoEnUnLocal[];
  movimientos: RenglonDeLibreta[];
  /** Lo último que sumó y todavía no vio, para anunciarlo una vez. */
  novedad: RenglonDeLibreta | null;
  congelada: boolean;
}

/** La billetera de una cuenta: el total, lo de cada local y lo último. */
export async function billeteraDelUsuario(usuarioId: string): Promise<Billetera> {
  const [usuario, saldos, filas] = await Promise.all([
    prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      select: { tucusCongeladosEn: true, ultimoMovimientoVisto: true },
    }),
    prisma.saldoDeTucus.findMany({
      where: { usuarioId },
      select: {
        comercioId: true,
        saldo: true,
        comercio: { select: { nombre: true, estado: true, imagenPortada: true } },
      },
    }),
    prisma.movimientoDeTucus.findMany({
      where: { usuarioId, comercioId: { not: null } },
      orderBy: { numero: "desc" },
      take: MAXIMO_DE_MOVIMIENTOS_EN_LISTA,
      select: RENGLON,
    }),
  ]);

  const locales = saldos
    .map((s) => ({
      comercioId: s.comercioId,
      nombre: s.comercio.nombre,
      saldo: s.saldo,
      // La de un local suspendido no se muestra, igual que en el directorio.
      foto: s.comercio.estado === "APROBADO" ? urlPublica(s.comercio.imagenPortada) : null,
    }))
    .sort((a, b) => b.saldo - a.saldo || a.nombre.localeCompare(b.nombre, "es"));
  const movimientos = filas.map(aRenglon);
  const novedad =
    movimientos.find(
      (m) =>
        m.numero > usuario.ultimoMovimientoVisto &&
        m.cantidad > 0 &&
        (m.motivo === "COMPRA" || m.motivo === "VISITA"),
    ) ?? null;

  return {
    total: locales.reduce((suma, l) => suma + l.saldo, 0),
    locales,
    movimientos,
    novedad,
    congelada: usuario.tucusCongeladosEn !== null,
  };
}

/** Marca como vista la libreta hasta `numero`: el anuncio no se repite. */
export async function marcarMovimientosVistos(usuarioId: string, numero: number): Promise<void> {
  await prisma.usuario.updateMany({
    where: { id: usuarioId, ultimoMovimientoVisto: { lt: numero } },
    data: { ultimoMovimientoVisto: numero },
  });
}

export interface DetalleDeMovimiento extends RenglonDeLibreta {
  /** El local, con su color e id para volver a su tarjeta. */
  comercio: { id: string; nombre: string } | null;
  /** La compra que lo originó, si fue una compra o su anulación. */
  compra: {
    importeCentavos: number;
    tucus: number;
    centavosPorTucu: number;
    numeroDeTicket: string | null;
    anuladaEn: Date | null;
  } | null;
  /** La visita que lo originó, si fue una visita o su anulación. */
  visita: { tucus: number; anuladaEn: Date | null } | null;
  /** El cupón, si fue un canje pagado con Tucus o su devolución. */
  cupon: { id: string; titulo: string; sello: string } | null;
  /**
   * El otro renglón del mismo hecho: en una carga, su anulación (si la hubo);
   * en una anulación o reversión, la carga que deshizo. Para ir de uno al otro.
   */
  relacionado: { id: string; motivo: MotivoDeTucus; creadoEn: Date } | null;
}

/**
 * Un renglón de la libreta de una cuenta, con todo lo que hace falta para su
 * comprobante. `null` si el id no tiene forma de UUID, no existe o es de otra
 * cuenta: desde afuera las tres cosas se ven igual.
 */
export async function movimientoDelUsuario(
  usuarioId: string,
  movimientoId: string,
): Promise<DetalleDeMovimiento | null> {
  if (!esUuid(movimientoId)) return null;
  const fila = await prisma.movimientoDeTucus.findFirst({
    where: { id: movimientoId.toLowerCase(), usuarioId },
    select: {
      ...RENGLON,
      compraId: true,
      visitaId: true,
      canjeId: true,
      canje: { select: { cupon: { select: { id: true, titulo: true, sello: true } } } },
      comercio: { select: { id: true, nombre: true } },
      compra: {
        select: {
          importeCentavos: true,
          tucus: true,
          centavosPorTucu: true,
          numeroDeTicket: true,
          anuladaEn: true,
        },
      },
      visita: { select: { tucus: true, anuladaEn: true } },
    },
  });
  if (!fila) return null;

  const { compraId, visitaId, canjeId, canje, comercio, compra, visita, ...resto } = fila;
  const relacionado =
    compraId || visitaId || canjeId
      ? await prisma.movimientoDeTucus.findFirst({
          where: {
            usuarioId,
            id: { not: fila.id },
            ...(compraId ? { compraId } : visitaId ? { visitaId } : { canjeId }),
          },
          orderBy: { numero: "asc" },
          select: { id: true, motivo: true, creadoEn: true },
        })
      : null;

  return {
    ...resto,
    local: comercio?.nombre ?? null,
    importeCentavos: compra?.importeCentavos ?? null,
    comercio,
    compra,
    visita,
    cupon: canje?.cupon ?? null,
    relacionado,
  };
}

/**
 * El id de un local aprobado a partir de su slug, para llevar de un cupón a la
 * tarjeta del local en la app (que va por id). `null` si no hay uno aprobado.
 */
export async function idDeLocalAprobado(slug: string): Promise<string | null> {
  const comercio = await prisma.comercio.findFirst({
    where: { slug, estado: "APROBADO" },
    select: { id: true },
  });
  return comercio?.id ?? null;
}

/** Los Tucus de una cuenta en un local: saldo, regla y movimientos. `null` si el local no existe. */
export async function libretaEnLocal(usuarioId: string, comercioId: string) {
  if (!esUuid(comercioId)) return null;
  const id = comercioId.toLowerCase();
  const comercio = await prisma.comercio.findUnique({
    where: { id },
    select: { id: true, nombre: true, slug: true, planta: true, numeroLocal: true },
  });
  if (!comercio) return null;

  const [saldo, regla, filas] = await Promise.all([
    saldoEnLocal(prisma, usuarioId, id),
    reglaVigente(id),
    prisma.movimientoDeTucus.findMany({
      where: { usuarioId, comercioId: id },
      orderBy: { numero: "desc" },
      take: 100,
      select: RENGLON,
    }),
  ]);
  return { comercio, saldo, regla, movimientos: filas.map(aRenglon) };
}

// --------------------------------------------------------------------------
// Caja: quién está y qué se le puede cargar
// --------------------------------------------------------------------------

export interface ClienteEnCaja {
  usuarioId: string;
  nombre: string;
  llegadaEn: Date;
  saldo: number;
}

/** Quién escaneó el QR de la caja en los últimos 15 minutos y no fue atendido. */
export async function clientesEnCaja(comercioId: string, ahora: Date): Promise<ClienteEnCaja[]> {
  const filas = await prisma.presenciaEnCaja.findMany({
    where: {
      comercioId,
      atendidaEn: null,
      llegadaEn: { gte: new Date(ahora.getTime() - DURACION_EN_CAJA) },
    },
    orderBy: { llegadaEn: "desc" },
    take: 30,
    select: { usuarioId: true, llegadaEn: true, usuario: { select: { nombre: true } } },
  });
  const saldos = await prisma.saldoDeTucus.findMany({
    where: { comercioId, usuarioId: { in: filas.map((f) => f.usuarioId) } },
    select: { usuarioId: true, saldo: true },
  });
  const saldoDe = new Map(saldos.map((s) => [s.usuarioId, s.saldo]));
  return filas.map((f) => ({
    usuarioId: f.usuarioId,
    nombre: nombreEnCaja(f.usuario.nombre),
    llegadaEn: f.llegadaEn,
    saldo: saldoDe.get(f.usuarioId) ?? 0,
  }));
}

interface ComercioParaCargar {
  id: string;
  estado: "PENDIENTE" | "APROBADO" | "RECHAZADO";
  esEjemplo: boolean;
  visitasBloqueadas: boolean;
}

/** Todo lo que la regla necesita, leído con el cliente que se pase. */
async function datosDeCarga(
  cliente: Cliente | typeof prisma,
  comercio: ComercioParaCargar,
  vendedorId: string,
  usuarioId: string,
  ahora: Date,
) {
  const [persona, presencia, visitaDeHoy, regla, saldo] = await Promise.all([
    cliente.usuario.findUnique({
      where: { id: usuarioId },
      select: { id: true, nombre: true, rol: true, email: true, tucusCongeladosEn: true },
    }),
    cliente.presenciaEnCaja.findUnique({
      where: { usuarioId_comercioId: { usuarioId, comercioId: comercio.id } },
      select: { llegadaEn: true, atendidaEn: true },
    }),
    cliente.visita.count({
      where: { usuarioId, comercioId: comercio.id, dia: diaEnTucuman(ahora) },
    }),
    reglaVigente(comercio.id, cliente),
    saldoEnLocal(cliente, usuarioId, comercio.id),
  ]);
  if (!persona) return null;

  const datos = {
    vendedor: { usuarioId: vendedorId },
    comercio: {
      estado: comercio.estado,
      esEjemplo: comercio.esEjemplo,
      cargasBloqueadas: comercio.visitasBloqueadas,
    },
    cliente: {
      id: persona.id,
      rol: persona.rol,
      esFicticia: esCuentaFicticia(persona.email),
      congelado: persona.tucusCongeladosEn !== null,
    },
    presencia,
  };
  return {
    persona,
    regla,
    saldo,
    compra: puedeCargar(datos, ahora),
    visita: puedeCargar(datos, ahora, {
      tucusPorVisita: regla.tucusPorVisita,
      yaSumadaHoy: visitaDeHoy > 0,
    }),
  };
}

export interface ClienteParaCargar {
  usuarioId: string;
  nombre: string;
  saldo: number;
  regla: ReglaVigente;
  compra: VeredictoDeCarga;
  visita: VeredictoDeCarga;
}

/** Lo que la caja muestra al elegir a un cliente. `null` si no existe. */
export async function clienteParaCargar({
  comercio,
  vendedorId,
  usuarioId,
  ahora,
}: {
  comercio: ComercioParaCargar;
  vendedorId: string;
  usuarioId: string;
  ahora: Date;
}): Promise<ClienteParaCargar | null> {
  if (!esUuid(usuarioId)) return null;
  const datos = await datosDeCarga(prisma, comercio, vendedorId, usuarioId.toLowerCase(), ahora);
  if (!datos) return null;
  return {
    usuarioId: datos.persona.id,
    nombre: nombreEnCaja(datos.persona.nombre),
    saldo: datos.saldo,
    regla: datos.regla,
    compra: datos.compra,
    visita: datos.visita,
  };
}

// --------------------------------------------------------------------------
// Caja: cargar una compra o una visita
// --------------------------------------------------------------------------

export interface Comprobante {
  /** De la compra o de la visita. */
  id: string;
  tipo: "compra" | "visita";
  nombre: string;
  tucus: number;
  importeCentavos: number | null;
  centavosPorTucu: number | null;
  numeroDeTicket: string | null;
  saldoAnterior: number;
  saldoNuevo: number;
  creadoEn: Date;
  /** La visita que se cargó junto con la compra, si se cargó. */
  visita: { id: string; tucus: number } | null;
}

export type ResultadoDeCarga =
  | { ok: true; comprobante: Comprobante; repetida: boolean }
  | {
      ok: false;
      motivo:
        | MotivoDeNoCargar
        | ProblemaDeImporte
        | "no-encontrado"
        | "regla-cambio"
        | "ticket-repetido"
        | "clave-usada";
    };

/** Un paso no se cumplió: se deshace todo. */
class CargaRechazada extends Error {
  constructor(readonly motivo: Exclude<ResultadoDeCarga, { ok: true }>["motivo"]) {
    super(`carga rechazada: ${motivo}`);
    this.name = "CargaRechazada";
  }
}

/** El comprobante de una compra, armado desde la base. */
async function comprobanteDeCompra(
  cliente: Cliente | typeof prisma,
  compraId: string,
  comercioId: string,
): Promise<Comprobante | null> {
  const compra = await cliente.compraConTucus.findFirst({
    where: { id: compraId, comercioId },
    select: {
      id: true,
      tucus: true,
      importeCentavos: true,
      centavosPorTucu: true,
      numeroDeTicket: true,
      creadoEn: true,
      usuarioId: true,
      usuario: { select: { nombre: true } },
      movimientos: {
        where: { motivo: "COMPRA" },
        select: { saldoEnLocal: true, cantidad: true },
        take: 1,
      },
    },
  });
  if (!compra) return null;
  const renglon = compra.movimientos[0];
  // La visita que fue con la compra: misma persona, mismo local, mismo instante.
  const visita = await cliente.visita.findFirst({
    where: { usuarioId: compra.usuarioId, comercioId, creadoEn: compra.creadoEn },
    select: {
      id: true,
      tucus: true,
      movimientos: { where: { motivo: "VISITA" }, select: { saldoEnLocal: true }, take: 1 },
    },
  });
  const saldoTrasLaCompra = renglon?.saldoEnLocal ?? 0;
  const saldoNuevo = visita?.movimientos[0]?.saldoEnLocal ?? saldoTrasLaCompra;
  return {
    id: compra.id,
    tipo: "compra",
    nombre: nombreEnCaja(compra.usuario.nombre),
    tucus: compra.tucus,
    importeCentavos: compra.importeCentavos,
    centavosPorTucu: compra.centavosPorTucu,
    numeroDeTicket: compra.numeroDeTicket,
    saldoAnterior: saldoTrasLaCompra - (renglon?.cantidad ?? 0),
    saldoNuevo,
    creadoEn: compra.creadoEn,
    visita: visita && { id: visita.id, tucus: visita.tucus },
  };
}

/** El comprobante de una compra de este local, para la pantalla «Listo». */
export async function comprobanteDelLocal(
  compraId: string,
  comercioId: string,
): Promise<Comprobante | null> {
  if (!esUuid(compraId)) return null;
  return comprobanteDeCompra(prisma, compraId.toLowerCase(), comercioId);
}

/**
 * Carga una compra: los Tucus salen del importe y de la regla vigente, que se
 * recalculan acá.
 *
 * Todo en una transacción, con la cuenta del cliente bloqueada desde el
 * principio, así que dos toques de la misma caja —o dos cajas— van en fila:
 *
 *  1. Si ya hay una compra con esta `clave`, es un reintento: si dice lo mismo
 *     se devuelve esa (`repetida`), y si dice otra cosa se rechaza.
 *  2. La regla completa (`puedeCargar`) contra lo recién leído: el cliente
 *     sigue en caja, el local sigue aprobado.
 *  3. Si la regla cambió desde que el vendedor vio la revisión, no se carga:
 *     tiene que volver a confirmar con la nueva.
 *  4. La compra, el renglón, los saldos y la presencia atendida, juntos.
 *  5. Con `conVisita`, también la visita del día, en la misma transacción:
 *     la compra y la visita son una sola carga para ese escaneo. Si la visita
 *     ya no corresponde (otra caja la sumó recién), va sólo la compra y el
 *     comprobante sale sin visita.
 */
export async function cargarCompra({
  comercio,
  vendedorId,
  usuarioId,
  importeCentavos,
  numeroDeTicket,
  clave,
  centavosPorTucuEsperados,
  conVisita = false,
  ahora,
}: {
  comercio: ComercioParaCargar;
  vendedorId: string;
  usuarioId: string;
  importeCentavos: number;
  numeroDeTicket: string | null;
  /** La clave del intento, generada por la pantalla de la caja. */
  clave: string;
  /** La regla que el vendedor vio en la revisión. */
  centavosPorTucuEsperados: number;
  /** Sumarle también la visita de hoy. */
  conVisita?: boolean;
  ahora: Date;
}): Promise<ResultadoDeCarga> {
  if (!esUuid(usuarioId)) return { ok: false, motivo: "no-encontrado" };
  const clienteId = usuarioId.toLowerCase();

  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await bloquearCuenta(tx, clienteId))) throw new CargaRechazada("no-encontrado");

      const previa = await tx.compraConTucus.findUnique({
        where: { claveDeIdempotencia: clave },
        select: { id: true, comercioId: true, usuarioId: true, importeCentavos: true },
      });
      if (previa) {
        const misma =
          previa.comercioId === comercio.id &&
          previa.usuarioId === clienteId &&
          previa.importeCentavos === importeCentavos;
        if (!misma) throw new CargaRechazada("clave-usada");
        const comprobante = await comprobanteDeCompra(tx, previa.id, comercio.id);
        if (!comprobante) throw new CargaRechazada("clave-usada");
        return { ok: true, comprobante, repetida: true } as const;
      }

      const local = await tx.comercio.findUniqueOrThrow({
        where: { id: comercio.id },
        select: { id: true, estado: true, esEjemplo: true, visitasBloqueadas: true },
      });
      const datos = await datosDeCarga(tx, local, vendedorId, clienteId, ahora);
      if (!datos) throw new CargaRechazada("no-encontrado");
      if (!datos.compra.ok) throw new CargaRechazada(datos.compra.motivo);
      if (datos.regla.centavosPorTucu !== centavosPorTucuEsperados) {
        throw new CargaRechazada("regla-cambio");
      }
      const problema = validarImporte(importeCentavos, datos.regla);
      if (problema) throw new CargaRechazada(problema);

      if (numeroDeTicket) {
        const repetido = await tx.compraConTucus.count({
          where: { comercioId: comercio.id, numeroDeTicket },
        });
        if (repetido > 0) throw new CargaRechazada("ticket-repetido");
      }

      const tucus = tucusPorCompra(importeCentavos, datos.regla);
      const compraId = randomUUID();
      await tx.compraConTucus.create({
        data: {
          id: compraId,
          usuarioId: clienteId,
          comercioId: comercio.id,
          importeCentavos,
          tucus,
          reglaId: datos.regla.id,
          centavosPorTucu: datos.regla.centavosPorTucu,
          numeroDeTicket,
          claveDeIdempotencia: clave,
          confirmadaPorId: vendedorId,
          creadoEn: ahora,
        },
        select: { id: true },
      });
      const { antes, despues } = await anotarMovimiento(tx, {
        usuarioId: clienteId,
        comercioId: comercio.id,
        cantidad: tucus,
        motivo: "COMPRA",
        compraId,
        ahora,
      });

      let visita: Comprobante["visita"] = null;
      let saldoNuevo = despues;
      if (conVisita && datos.visita.ok) {
        visita = { id: randomUUID(), tucus: datos.regla.tucusPorVisita };
        await tx.visita.create({
          data: {
            id: visita.id,
            usuarioId: clienteId,
            comercioId: comercio.id,
            dia: diaEnTucuman(ahora),
            tucus: visita.tucus,
            confirmadaPorId: vendedorId,
            creadoEn: ahora,
          },
          select: { id: true },
        });
        ({ despues: saldoNuevo } = await anotarMovimiento(tx, {
          usuarioId: clienteId,
          comercioId: comercio.id,
          cantidad: visita.tucus,
          motivo: "VISITA",
          visitaId: visita.id,
          ahora,
        }));
      }

      await tx.presenciaEnCaja.update({
        where: { usuarioId_comercioId: { usuarioId: clienteId, comercioId: comercio.id } },
        data: { atendidaEn: ahora },
        select: { atendidaEn: true },
      });

      return {
        ok: true,
        repetida: false,
        comprobante: {
          id: compraId,
          tipo: "compra",
          nombre: nombreEnCaja(datos.persona.nombre),
          tucus,
          importeCentavos,
          centavosPorTucu: datos.regla.centavosPorTucu,
          numeroDeTicket,
          saldoAnterior: antes,
          saldoNuevo,
          creadoEn: ahora,
          visita,
        },
      } as const;
    }, OPCIONES_DE_TRANSACCION);
  } catch (error) {
    if (error instanceof CargaRechazada) return { ok: false, motivo: error.motivo };
    if (esChoqueDeUnicidad(error, "numeroDeTicket")) return { ok: false, motivo: "ticket-repetido" };
    if (esChoqueDeUnicidad(error, "claveDeIdempotencia")) return { ok: false, motivo: "clave-usada" };
    throw error;
  }
}

/**
 * Carga la visita de alguien que está en caja y no compró: los Tucus por
 * visita de la regla, una vez por día y por local (la base lo garantiza con
 * su unicidad).
 */
export async function cargarVisita({
  comercio,
  vendedorId,
  usuarioId,
  ahora,
}: {
  comercio: ComercioParaCargar;
  vendedorId: string;
  usuarioId: string;
  ahora: Date;
}): Promise<ResultadoDeCarga> {
  if (!esUuid(usuarioId)) return { ok: false, motivo: "no-encontrado" };
  const clienteId = usuarioId.toLowerCase();
  const dia = diaEnTucuman(ahora);

  try {
    return await prisma.$transaction(async (tx) => {
      if (!(await bloquearCuenta(tx, clienteId))) throw new CargaRechazada("no-encontrado");

      const local = await tx.comercio.findUniqueOrThrow({
        where: { id: comercio.id },
        select: { id: true, estado: true, esEjemplo: true, visitasBloqueadas: true },
      });
      const datos = await datosDeCarga(tx, local, vendedorId, clienteId, ahora);
      if (!datos) throw new CargaRechazada("no-encontrado");
      if (!datos.visita.ok) throw new CargaRechazada(datos.visita.motivo);

      const visitaId = randomUUID();
      const tucus = datos.regla.tucusPorVisita;
      await tx.visita.create({
        data: {
          id: visitaId,
          usuarioId: clienteId,
          comercioId: comercio.id,
          dia,
          tucus,
          confirmadaPorId: vendedorId,
          creadoEn: ahora,
        },
        select: { id: true },
      });
      const { antes, despues } = await anotarMovimiento(tx, {
        usuarioId: clienteId,
        comercioId: comercio.id,
        cantidad: tucus,
        motivo: "VISITA",
        visitaId,
        ahora,
      });
      await tx.presenciaEnCaja.update({
        where: { usuarioId_comercioId: { usuarioId: clienteId, comercioId: comercio.id } },
        data: { atendidaEn: ahora },
        select: { atendidaEn: true },
      });

      return {
        ok: true,
        repetida: false,
        comprobante: {
          id: visitaId,
          tipo: "visita",
          nombre: nombreEnCaja(datos.persona.nombre),
          tucus,
          importeCentavos: null,
          centavosPorTucu: null,
          numeroDeTicket: null,
          saldoAnterior: antes,
          saldoNuevo: despues,
          creadoEn: ahora,
          visita: null,
        },
      } as const;
    }, OPCIONES_DE_TRANSACCION);
  } catch (error) {
    if (error instanceof CargaRechazada) return { ok: false, motivo: error.motivo };
    if (esChoqueDeUnicidad(error)) return { ok: false, motivo: "ya-sumada" };
    throw error;
  }
}

// --------------------------------------------------------------------------
// Caja: lo del día y las anulaciones
// --------------------------------------------------------------------------

export interface CargaReciente {
  id: string;
  tipo: "compra" | "visita";
  nombre: string;
  tucus: number;
  importeCentavos: number | null;
  numeroDeTicket: string | null;
  creadoEn: Date;
  anuladaEn: Date | null;
  anulable: boolean;
}

/** Las compras y visitas que este local cargó en las últimas 24 horas, lo último primero. */
export async function cargasRecientesDelComercio(
  comercioId: string,
  ahora: Date,
): Promise<CargaReciente[]> {
  const desde = new Date(ahora.getTime() - PLAZO_DE_ANULACION_DE_CARGA);
  const [compras, visitas] = await Promise.all([
    prisma.compraConTucus.findMany({
      where: { comercioId, creadoEn: { gte: desde } },
      orderBy: { creadoEn: "desc" },
      take: 100,
      select: {
        id: true,
        tucus: true,
        importeCentavos: true,
        numeroDeTicket: true,
        creadoEn: true,
        anuladaEn: true,
        usuario: { select: { nombre: true } },
      },
    }),
    prisma.visita.findMany({
      where: { comercioId, creadoEn: { gte: desde } },
      orderBy: { creadoEn: "desc" },
      take: 100,
      select: {
        id: true,
        tucus: true,
        creadoEn: true,
        anuladaEn: true,
        usuario: { select: { nombre: true } },
      },
    }),
  ]);

  const todas: CargaReciente[] = [
    ...compras.map(({ usuario, ...c }) => ({
      ...c,
      tipo: "compra" as const,
      nombre: nombreEnCaja(usuario.nombre),
      anulable: puedeAnularCarga(c, ahora).ok,
    })),
    ...visitas.map(({ usuario, ...v }) => ({
      ...v,
      tipo: "visita" as const,
      nombre: nombreEnCaja(usuario.nombre),
      importeCentavos: null,
      numeroDeTicket: null,
      anulable: puedeAnularCarga(v, ahora).ok,
    })),
  ];
  return todas.sort((a, b) => b.creadoEn.getTime() - a.creadoEn.getTime()).slice(0, 100);
}

/** Lo del turno, para el inicio de la caja: el día de hoy en Tucumán. */
export async function resumenDelDia(comercioId: string, ahora: Date) {
  const dia = diaEnTucuman(ahora);
  // Medianoche de Tucumán (UTC−3) en UTC.
  const desde = new Date(dia.getTime() + 3 * 60 * 60 * 1000);
  const [compras, visitas] = await Promise.all([
    prisma.compraConTucus.aggregate({
      where: { comercioId, creadoEn: { gte: desde }, anuladaEn: null },
      _count: { _all: true },
      _sum: { tucus: true },
    }),
    prisma.visita.aggregate({
      where: { comercioId, dia, anuladaEn: null },
      _count: { _all: true },
      _sum: { tucus: true },
    }),
  ]);
  return {
    operaciones: compras._count._all + visitas._count._all,
    compras: compras._count._all,
    visitas: visitas._count._all,
    tucus: (compras._sum.tucus ?? 0) + (visitas._sum.tucus ?? 0),
  };
}

export type ResultadoDeAnulacion =
  | { ok: true }
  | { ok: false; motivo: MotivoDeNoAnularCarga | "no-encontrada" | "ya-usados" };

/**
 * Deshace una compra que este local cargó, dentro de las 24 horas, y le
 * descuenta al cliente los Tucus que le dio. Si ya no los tiene en este local,
 * no se anula: el saldo nunca queda negativo por una anulación del local.
 */
export async function anularCompra({
  compraId,
  comercioId,
  usuarioId,
  ahora,
}: {
  compraId: string;
  comercioId: string;
  /** Quién anula. */
  usuarioId: string;
  ahora: Date;
}): Promise<ResultadoDeAnulacion> {
  if (!esUuid(compraId)) return { ok: false, motivo: "no-encontrada" };
  const id = compraId.toLowerCase();

  const compra = await prisma.compraConTucus.findFirst({
    where: { id, comercioId },
    select: { usuarioId: true, tucus: true, creadoEn: true, anuladaEn: true },
  });
  if (!compra) return { ok: false, motivo: "no-encontrada" };
  const previo = puedeAnularCarga(compra, ahora);
  if (!previo.ok) return previo;

  return prisma
    .$transaction(async (tx) => {
      const marcada = await tx.compraConTucus.updateMany({
        where: {
          id,
          comercioId,
          anuladaEn: null,
          creadoEn: { gte: new Date(ahora.getTime() - PLAZO_DE_ANULACION_DE_CARGA) },
        },
        data: { anuladaEn: ahora, anuladaPorId: usuarioId },
      });
      if (marcada.count !== 1) return { ok: false, motivo: "ya-anulada" } as const;
      await anotarMovimiento(tx, {
        usuarioId: compra.usuarioId,
        comercioId,
        cantidad: -compra.tucus,
        motivo: "ANULACION_DE_COMPRA",
        compraId: id,
        ahora,
        sinNegativo: true,
      });
      return { ok: true } as const;
    }, OPCIONES_DE_TRANSACCION)
    .catch((error: unknown) => {
      if (error instanceof SaldoInsuficiente) return { ok: false, motivo: "ya-usados" } as const;
      throw error;
    });
}

/** Lo mismo que `anularCompra`, para una visita. */
export async function anularVisita({
  visitaId,
  comercioId,
  usuarioId,
  ahora,
}: {
  visitaId: string;
  comercioId: string;
  usuarioId: string;
  ahora: Date;
}): Promise<ResultadoDeAnulacion> {
  if (!esUuid(visitaId)) return { ok: false, motivo: "no-encontrada" };
  const id = visitaId.toLowerCase();

  const visita = await prisma.visita.findFirst({
    where: { id, comercioId },
    select: { usuarioId: true, tucus: true, creadoEn: true, anuladaEn: true },
  });
  if (!visita) return { ok: false, motivo: "no-encontrada" };
  const previo = puedeAnularCarga(visita, ahora);
  if (!previo.ok) return previo;

  return prisma
    .$transaction(async (tx) => {
      const marcada = await tx.visita.updateMany({
        where: {
          id,
          comercioId,
          anuladaEn: null,
          creadoEn: { gte: new Date(ahora.getTime() - PLAZO_DE_ANULACION_DE_CARGA) },
        },
        data: { anuladaEn: ahora, anuladaPorId: usuarioId },
      });
      if (marcada.count !== 1) return { ok: false, motivo: "ya-anulada" } as const;
      await anotarMovimiento(tx, {
        usuarioId: visita.usuarioId,
        comercioId,
        cantidad: -visita.tucus,
        motivo: "ANULACION_DE_VISITA",
        visitaId: id,
        ahora,
        sinNegativo: true,
      });
      return { ok: true } as const;
    }, OPCIONES_DE_TRANSACCION)
    .catch((error: unknown) => {
      if (error instanceof SaldoInsuficiente) return { ok: false, motivo: "ya-usados" } as const;
      throw error;
    });
}

// --------------------------------------------------------------------------
// Municipalidad: revertir una carga
// --------------------------------------------------------------------------

export type ResultadoDeReversion =
  | { ok: true; usuarioId: string; comercioId: string }
  | { ok: false; motivo: "no-encontrada" | "ya-anulada" | "no-permitido" };

/**
 * La Municipalidad deshace una visita o una compra al auditar y le quita al
 * cliente los Tucus que le dio. Lo registra en `RegistroDeAdmin`, con el
 * motivo.
 *
 * A diferencia de la anulación del local, no tiene plazo y **puede dejar el
 * saldo del local en negativo**: si esos Tucus ya se usaron, la cuenta queda
 * debiendo en ese local y lo que gane después ahí lo va cubriendo.
 *
 * `soloDeEjemplo`: el administrador de demostración sólo revierte cargas en
 * locales de ejemplo. Se verifica contra la base.
 */
export async function revertirCargaMunicipal({
  tipo,
  id: idCrudo,
  adminId,
  motivo,
  soloDeEjemplo,
  ahora,
}: {
  tipo: "visita" | "compra";
  id: string;
  adminId: string;
  motivo: string;
  soloDeEjemplo: boolean;
  ahora: Date;
}): Promise<ResultadoDeReversion> {
  if (!esUuid(idCrudo)) return { ok: false, motivo: "no-encontrada" };
  const id = idCrudo.toLowerCase();

  return prisma.$transaction(async (tx) => {
    const carga =
      tipo === "visita"
        ? await tx.visita.findUnique({
            where: { id },
            select: { usuarioId: true, comercioId: true, tucus: true, comercio: { select: { esEjemplo: true } } },
          })
        : await tx.compraConTucus.findUnique({
            where: { id },
            select: { usuarioId: true, comercioId: true, tucus: true, comercio: { select: { esEjemplo: true } } },
          });
    if (!carga) return { ok: false, motivo: "no-encontrada" } as const;
    if (soloDeEjemplo && !carga.comercio.esEjemplo) {
      return { ok: false, motivo: "no-permitido" } as const;
    }

    const marca = { where: { id, anuladaEn: null }, data: { anuladaEn: ahora, anuladaPorId: adminId } };
    const marcada =
      tipo === "visita" ? await tx.visita.updateMany(marca) : await tx.compraConTucus.updateMany(marca);
    if (marcada.count !== 1) return { ok: false, motivo: "ya-anulada" } as const;

    await anotarMovimiento(tx, {
      usuarioId: carga.usuarioId,
      comercioId: carga.comercioId,
      cantidad: -carga.tucus,
      motivo: "REVERSION_MUNICIPAL",
      visitaId: tipo === "visita" ? id : null,
      compraId: tipo === "compra" ? id : null,
      ahora,
    });
    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId,
        accion: tipo === "visita" ? "REVERTIR_VISITA" : "REVERTIR_COMPRA",
        usuarioId: carga.usuarioId,
        comercioId: carga.comercioId,
        visitaId: tipo === "visita" ? id : null,
        compraId: tipo === "compra" ? id : null,
        motivo,
        creadoEn: ahora,
      },
      select: { id: true },
    });
    return { ok: true, usuarioId: carga.usuarioId, comercioId: carga.comercioId } as const;
  }, OPCIONES_DE_TRANSACCION);
}

// --------------------------------------------------------------------------
// Municipalidad: congelar una cuenta, pausar un local
// --------------------------------------------------------------------------

/**
 * Congela o descongela los Tucus de una cuenta, y lo registra. Congelada, a la
 * cuenta no se le cargan Tucus en ningún local.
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
 * Le quita (o le devuelve) a un local la posibilidad de cargar Tucus —compras
 * y visitas—, y lo registra. El resto del local sigue igual.
 *
 * `soloDeEjemplo`: el administrador de demostración sólo pausa locales de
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

// --------------------------------------------------------------------------
// Para Migue
// --------------------------------------------------------------------------

/**
 * Lo que Migue sabe de un local para sugerir un precio: cuántos clientes
 * tienen Tucus, el saldo del medio y cuánto se carga por compra en el último
 * mes. Sólo números agregados: ni nombres ni saldos de nadie en particular.
 */
export async function datosDelLocalParaMigue(
  comercioId: string,
  ahora: Date,
): Promise<DatosDelLocalParaMigue> {
  const desde = new Date(ahora.getTime() - 30 * 24 * 60 * 60 * 1000);
  const [mediana, compras] = await Promise.all([
    prisma.$queryRaw<{ clientes: bigint; mediana: number | null }[]>`
      SELECT COUNT(*) AS "clientes",
             percentile_disc(0.5) WITHIN GROUP (ORDER BY "saldo") AS "mediana"
      FROM "saldos_de_tucus"
      WHERE "comercioId" = ${comercioId}::uuid AND "saldo" > 0`,
    prisma.compraConTucus.aggregate({
      where: { comercioId, anuladaEn: null, creadoEn: { gte: desde } },
      _count: { _all: true },
      _avg: { tucus: true },
    }),
  ]);
  const fila = mediana[0];
  return {
    clientesConTucus: Number(fila?.clientes ?? 0),
    // Con menos de tres clientes, la mediana sería el saldo de alguien.
    saldoMediano: Number(fila?.clientes ?? 0) >= 3 ? (fila?.mediana ?? null) : null,
    comprasDelMes: compras._count._all,
    tucusPorCompraPromedio:
      compras._avg.tucus === null ? null : Math.round(compras._avg.tucus),
  };
}

/** Los saldos de una cuenta por local, para decir qué cupones le alcanzan. */
export async function saldosPorLocal(usuarioId: string): Promise<Map<string, number>> {
  const filas = await prisma.saldoDeTucus.findMany({
    where: { usuarioId },
    select: { comercioId: true, saldo: true },
  });
  return new Map(filas.map((fila) => [fila.comercioId, fila.saldo]));
}
