import type { MotivoDeTucus, Rol } from "@prisma/client";

import {
  nombreParaQuienMira,
  veDatosDeLaPersona,
  type QuienMira,
} from "@/lib/admin-reglas";
import { prisma } from "@/lib/db";
import { esUuid } from "@/lib/filtros-publicos";
import {
  claveDeLibreta,
  verificarLibreta,
  type RenglonGuardado,
  type ResultadoDeVerificacion,
} from "@/lib/tucus-huella";
import {
  rafagas,
  resumenPorLocal,
  vecinosFrecuentes,
  visitasCruzadas,
  type VisitaParaSenales,
} from "@/lib/tucus-senales";

/**
 * Las lecturas del panel municipal de Tucus: cuánto hay, de dónde salió, qué
 * conviene revisar y si el registro está entero.
 *
 * Es de lectura. Las acciones (congelar, revertir, bloquear) están en
 * `src/lib/tucus-datos.ts`.
 *
 * Los nombres de las personas pasan por `nombreParaQuienMira`: el
 * administrador de demostración no ve el de una cuenta real.
 */

/** Cuántos días para atrás miran las señales y el resumen por local. */
export const DIAS_DE_AUDITORIA = 30;
const DIA = 24 * 60 * 60 * 1000;

/** Tope de visitas que se analizan de una vez. Si hay más, se miran las más
 *  recientes y la pantalla lo dice. */
const MAXIMO_DE_VISITAS = 20_000;

/** Tope de renglones que se verifican de una vez. */
const MAXIMO_DE_RENGLONES = 100_000;

function desdeElPeriodo(ahora: Date): Date {
  return new Date(ahora.getTime() - DIAS_DE_AUDITORIA * DIA);
}

const RENGLON_PARA_VERIFICAR = {
  usuarioId: true,
  numero: true,
  cantidad: true,
  motivo: true,
  visitaId: true,
  creadoEn: true,
  disponibleDesde: true,
  huella: true,
} as const;

// --------------------------------------------------------------------------
// Las cifras
// --------------------------------------------------------------------------

export interface CifrasDeTucus {
  /** La suma de los saldos de todas las cuentas. */
  enCirculacion: number;
  /** Lo que todavía madura (visitas de las últimas 48 horas). */
  madurando: number;
  cuentasConTucus: number;
  visitasDelPeriodo: number;
  cuentasCongeladas: number;
  localesBloqueados: number;
}

export async function cifrasDeTucus(ahora: Date): Promise<CifrasDeTucus> {
  const [saldos, madurando, cuentasConTucus, visitas, congeladas, bloqueados] =
    await Promise.all([
      prisma.usuario.aggregate({ _sum: { saldoTucus: true } }),
      prisma.movimientoDeTucus.aggregate({
        where: { disponibleDesde: { gt: ahora } },
        _sum: { cantidad: true },
      }),
      prisma.usuario.count({ where: { saldoTucus: { not: 0 } } }),
      prisma.visita.count({
        where: { creadoEn: { gte: desdeElPeriodo(ahora) }, anuladaEn: null },
      }),
      prisma.usuario.count({ where: { tucusCongeladosEn: { not: null } } }),
      prisma.comercio.count({ where: { visitasBloqueadas: true } }),
    ]);

  return {
    enCirculacion: saldos._sum.saldoTucus ?? 0,
    madurando: madurando._sum.cantidad ?? 0,
    cuentasConTucus,
    visitasDelPeriodo: visitas,
    cuentasCongeladas: congeladas,
    localesBloqueados: bloqueados,
  };
}

// --------------------------------------------------------------------------
// La integridad del registro entero
// --------------------------------------------------------------------------

export interface IntegridadDelRegistro {
  cuentas: number;
  renglones: number;
  /** Las cuentas cuya libreta no verifica. */
  problemas: Array<{
    usuarioId: string;
    nombre: string;
    resultado: Extract<ResultadoDeVerificacion, { ok: false }>;
    saldo: number;
  }>;
  /** Hubo más renglones de los que se verifican de una vez. */
  parcial: boolean;
}

/**
 * Verifica la cadena de huellas de todas las cuentas con movimientos, y que
 * cada saldo sea la suma de su libreta.
 *
 * También mira las cuentas con saldo y **sin** renglones: un saldo puesto a
 * mano en la base, sin libreta, es justamente lo que se busca.
 */
export async function integridadDelRegistro(
  quienMira: QuienMira,
): Promise<IntegridadDelRegistro> {
  const [renglones, cuentas] = await Promise.all([
    prisma.movimientoDeTucus.findMany({
      select: RENGLON_PARA_VERIFICAR,
      orderBy: [{ usuarioId: "asc" }, { numero: "asc" }],
      take: MAXIMO_DE_RENGLONES + 1,
    }),
    prisma.usuario.findMany({
      where: { OR: [{ saldoTucus: { not: 0 } }, { movimientosDeTucus: { some: {} } }] },
      select: { id: true, nombre: true, email: true, saldoTucus: true },
    }),
  ]);

  const parcial = renglones.length > MAXIMO_DE_RENGLONES;
  const porCuenta = new Map<string, RenglonGuardado[]>();
  for (const renglon of renglones.slice(0, MAXIMO_DE_RENGLONES)) {
    const lista = porCuenta.get(renglon.usuarioId) ?? [];
    lista.push(renglon);
    porCuenta.set(renglon.usuarioId, lista);
  }

  const clave = claveDeLibreta();
  const problemas: IntegridadDelRegistro["problemas"] = [];
  for (const cuenta of cuentas) {
    // Con el tope alcanzado, una cuenta puede haber quedado cortada: se
    // verifica sólo si no es la última leída.
    const lista = porCuenta.get(cuenta.id) ?? [];
    if (parcial && lista.length > 0 && lista.at(-1) === renglones[MAXIMO_DE_RENGLONES - 1]) {
      continue;
    }
    const resultado = verificarLibreta(lista, cuenta.saldoTucus, clave);
    if (!resultado.ok) {
      problemas.push({
        usuarioId: cuenta.id,
        nombre: nombreParaQuienMira(quienMira, cuenta),
        resultado,
        saldo: cuenta.saldoTucus,
      });
    }
  }

  return {
    cuentas: cuentas.length,
    renglones: Math.min(renglones.length, MAXIMO_DE_RENGLONES),
    problemas,
    parcial,
  };
}

// --------------------------------------------------------------------------
// Señales y resumen por local
// --------------------------------------------------------------------------

interface Persona {
  id: string;
  nombre: string;
}

interface Local {
  id: string;
  nombre: string;
  esEjemplo: boolean;
  visitasBloqueadas: boolean;
}

export interface SenalesDeTucus {
  frecuentes: Array<{ vecino: Persona; local: Local; cantidad: number; proporcion: number }>;
  cruzadas: Array<{
    uno: { local: Local; visitas: number };
    otro: { local: Local; visitas: number };
  }>;
  rafagas: Array<{ local: Local; cantidad: number; desde: Date; hasta: Date }>;
  locales: Array<{
    local: Local;
    visitas: number;
    anuladas: number;
    vecinos: number;
    repetidores: number;
  }>;
  parcial: boolean;
}

/** Las señales de los últimos `DIAS_DE_AUDITORIA` días y el resumen por local. */
export async function senalesDeTucus(
  ahora: Date,
  quienMira: QuienMira,
): Promise<SenalesDeTucus> {
  const filas = await prisma.visita.findMany({
    where: { creadoEn: { gte: desdeElPeriodo(ahora) } },
    select: { usuarioId: true, comercioId: true, creadoEn: true, anuladaEn: true },
    orderBy: { creadoEn: "desc" },
    take: MAXIMO_DE_VISITAS + 1,
  });
  const parcial = filas.length > MAXIMO_DE_VISITAS;
  const visitas: VisitaParaSenales[] = filas.slice(0, MAXIMO_DE_VISITAS).map((fila) => ({
    usuarioId: fila.usuarioId,
    comercioId: fila.comercioId,
    creadoEn: fila.creadoEn,
    anulada: fila.anuladaEn !== null,
  }));

  const comercios = await prisma.comercio.findMany({
    select: {
      id: true,
      nombre: true,
      esEjemplo: true,
      visitasBloqueadas: true,
      usuarioId: true,
    },
  });
  const locales = new Map(comercios.map((c) => [c.id, c]));
  const duenios = new Map(comercios.map((c) => [c.id, c.usuarioId]));

  const frecuentes = vecinosFrecuentes(visitas);
  const cruzadas = visitasCruzadas(visitas, duenios);
  const enRafaga = rafagas(visitas);
  const resumen = resumenPorLocal(visitas);

  const cuentas = await prisma.usuario.findMany({
    where: { id: { in: [...new Set(frecuentes.map((f) => f.usuarioId))] } },
    select: { id: true, nombre: true, email: true },
  });
  const personas = new Map(
    cuentas.map((c) => [c.id, { id: c.id, nombre: nombreParaQuienMira(quienMira, c) }]),
  );

  const local = (id: string): Local => {
    const c = locales.get(id);
    return c
      ? { id, nombre: c.nombre, esEjemplo: c.esEjemplo, visitasBloqueadas: c.visitasBloqueadas }
      : { id, nombre: "Un local que ya no existe", esEjemplo: false, visitasBloqueadas: false };
  };

  return {
    frecuentes: frecuentes.map((f) => ({
      vecino: personas.get(f.usuarioId) ?? { id: f.usuarioId, nombre: "Una cuenta que ya no existe" },
      local: local(f.comercioId),
      cantidad: f.cantidad,
      proporcion: f.proporcion,
    })),
    cruzadas: cruzadas.map((c) => ({
      uno: { local: local(c.uno.comercioId), visitas: c.uno.visitasDelDuenioEnElOtro },
      otro: { local: local(c.otro.comercioId), visitas: c.otro.visitasDelDuenioEnElOtro },
    })),
    rafagas: enRafaga.map((r) => ({ local: local(r.comercioId), cantidad: r.cantidad, desde: r.desde, hasta: r.hasta })),
    locales: resumen.map((r) => ({ ...r, local: local(r.comercioId) })),
    parcial,
  };
}

// --------------------------------------------------------------------------
// Buscar una cuenta
// --------------------------------------------------------------------------

export interface CuentaEncontrada {
  id: string;
  nombre: string;
  rol: Rol;
  saldo: number;
  congelada: boolean;
}

/** Hasta 20 cuentas (no municipales) por nombre, correo o documento. */
export async function buscarCuentasDeTucus(
  q: string,
  quienMira: QuienMira,
): Promise<CuentaEncontrada[]> {
  const texto = q.trim().slice(0, 100);
  if (texto.length < 2) return [];
  const contiene = { contains: texto, mode: "insensitive" as const };

  const filas = await prisma.usuario.findMany({
    where: {
      rol: { not: "ADMIN" },
      OR: [{ nombre: contiene }, { email: contiene }, { documento: { contains: texto } }],
    },
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: true,
      saldoTucus: true,
      tucusCongeladosEn: true,
    },
    orderBy: { nombre: "asc" },
    take: 20,
  });

  // El de demostración sólo encuentra cuentas de ejemplo: buscar por nombre o
  // documento entre las reales ya sería ver datos personales.
  return filas
    .filter((fila) => veDatosDeLaPersona(quienMira, fila))
    .map((fila) => ({
      id: fila.id,
      nombre: fila.nombre,
      rol: fila.rol,
      saldo: fila.saldoTucus,
      congelada: fila.tucusCongeladosEn !== null,
    }));
}

// --------------------------------------------------------------------------
// La ficha de una cuenta
// --------------------------------------------------------------------------

/** Cuántos renglones de una libreta se muestran en la ficha. */
export const MAXIMO_DE_RENGLONES_EN_FICHA = 500;

export interface RenglonEnFicha {
  numero: number;
  cantidad: number;
  motivo: MotivoDeTucus;
  creadoEn: Date;
  disponibleDesde: Date;
  huella: string;
  visita: {
    id: string;
    local: { id: string; nombre: string };
    /** Quién la confirmó en el mostrador. */
    confirmadaPor: string | null;
    anulada: boolean;
  } | null;
}

export interface FichaDeTucus {
  cuenta: {
    id: string;
    nombre: string;
    email: string;
    rol: Rol;
    creadoEn: Date;
    saldo: number;
    disponibles: number;
    congeladaEn: Date | null;
    esFicticia: boolean;
    /** El local del que es dueña, si lo es. */
    local: { id: string; nombre: string } | null;
  };
  verificacion: ResultadoDeVerificacion;
  renglones: RenglonEnFicha[];
  /** Hay más renglones de los que se muestran (la verificación los mira todos). */
  recortada: boolean;
}

/** Toda la libreta de una cuenta, verificada. `null` si no existe o es municipal. */
export async function fichaDeTucus(
  usuarioId: string,
  ahora: Date,
  quienMira: QuienMira,
): Promise<FichaDeTucus | null> {
  if (!esUuid(usuarioId)) return null;
  const id = usuarioId.toLowerCase();

  const cuenta = await prisma.usuario.findUnique({
    where: { id },
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: true,
      creadoEn: true,
      saldoTucus: true,
      tucusCongeladosEn: true,
      comercio: { select: { id: true, nombre: true } },
    },
  });
  if (!cuenta || cuenta.rol === "ADMIN") return null;
  // El de demostración no abre la ficha de una persona real.
  if (!veDatosDeLaPersona(quienMira, cuenta)) return null;

  const [paraVerificar, filas] = await Promise.all([
    prisma.movimientoDeTucus.findMany({
      where: { usuarioId: id },
      select: RENGLON_PARA_VERIFICAR,
      orderBy: { numero: "asc" },
    }),
    prisma.movimientoDeTucus.findMany({
      where: { usuarioId: id },
      orderBy: { numero: "desc" },
      take: MAXIMO_DE_RENGLONES_EN_FICHA,
      select: {
        numero: true,
        cantidad: true,
        motivo: true,
        creadoEn: true,
        disponibleDesde: true,
        huella: true,
        visita: {
          select: {
            id: true,
            anuladaEn: true,
            comercio: { select: { id: true, nombre: true } },
            confirmadaPor: { select: { nombre: true, email: true } },
          },
        },
      },
    }),
  ]);

  let disponibles = 0;
  for (const r of paraVerificar) {
    if (r.disponibleDesde.getTime() <= ahora.getTime()) disponibles += r.cantidad;
  }

  return {
    cuenta: {
      id: cuenta.id,
      nombre: cuenta.nombre,
      email: cuenta.email,
      rol: cuenta.rol,
      creadoEn: cuenta.creadoEn,
      saldo: cuenta.saldoTucus,
      disponibles,
      congeladaEn: cuenta.tucusCongeladosEn,
      esFicticia: cuenta.email.trim().toLowerCase().endsWith(".invalid"),
      local: cuenta.comercio,
    },
    verificacion: verificarLibreta(paraVerificar, cuenta.saldoTucus, claveDeLibreta()),
    renglones: filas.map(({ visita, ...fila }) => ({
      ...fila,
      visita: visita
        ? {
            id: visita.id,
            local: visita.comercio,
            confirmadaPor: visita.confirmadaPor
              ? nombreParaQuienMira(quienMira, visita.confirmadaPor)
              : null,
            anulada: visita.anuladaEn !== null,
          }
        : null,
    })),
    recortada: paraVerificar.length > filas.length,
  };
}

// --------------------------------------------------------------------------
// Las visitas de un local
// --------------------------------------------------------------------------

/** Cuántas visitas de un local se muestran. */
export const MAXIMO_DE_VISITAS_DEL_LOCAL = 300;

export interface VisitasDelLocal {
  local: Local & { duenio: Persona | null };
  visitas: Array<{
    id: string;
    vecino: Persona & { esDuenioDeOtroLocal: boolean };
    confirmadaPor: string | null;
    tucus: number;
    creadoEn: Date;
    anuladaEn: Date | null;
  }>;
  recortada: boolean;
}

/** Las visitas que sumó un local en el período, lo último primero. */
export async function visitasDelLocal(
  comercioId: string,
  ahora: Date,
  quienMira: QuienMira,
): Promise<VisitasDelLocal | null> {
  if (!esUuid(comercioId)) return null;
  const id = comercioId.toLowerCase();

  const comercio = await prisma.comercio.findUnique({
    where: { id },
    select: {
      id: true,
      nombre: true,
      esEjemplo: true,
      visitasBloqueadas: true,
      usuario: { select: { id: true, nombre: true, email: true } },
    },
  });
  if (!comercio) return null;

  const filas = await prisma.visita.findMany({
    where: { comercioId: id, creadoEn: { gte: desdeElPeriodo(ahora) } },
    orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
    take: MAXIMO_DE_VISITAS_DEL_LOCAL + 1,
    select: {
      id: true,
      tucus: true,
      creadoEn: true,
      anuladaEn: true,
      confirmadaPor: { select: { nombre: true, email: true } },
      usuario: {
        select: { id: true, nombre: true, email: true, comercio: { select: { id: true } } },
      },
    },
  });

  return {
    local: {
      id: comercio.id,
      nombre: comercio.nombre,
      esEjemplo: comercio.esEjemplo,
      visitasBloqueadas: comercio.visitasBloqueadas,
      duenio: comercio.usuario
        ? { id: comercio.usuario.id, nombre: nombreParaQuienMira(quienMira, comercio.usuario) }
        : null,
    },
    visitas: filas.slice(0, MAXIMO_DE_VISITAS_DEL_LOCAL).map((fila) => ({
      id: fila.id,
      vecino: {
        id: fila.usuario.id,
        nombre: nombreParaQuienMira(quienMira, fila.usuario),
        esDuenioDeOtroLocal: fila.usuario.comercio !== null && fila.usuario.comercio.id !== id,
      },
      confirmadaPor: fila.confirmadaPor
        ? nombreParaQuienMira(quienMira, fila.confirmadaPor)
        : null,
      tucus: fila.tucus,
      creadoEn: fila.creadoEn,
      anuladaEn: fila.anuladaEn,
    })),
    recortada: filas.length > MAXIMO_DE_VISITAS_DEL_LOCAL,
  };
}
