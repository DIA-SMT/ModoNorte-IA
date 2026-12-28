import { Prisma, type MotivoDeTucus, type Rubro } from "@prisma/client";

import { nombreParaQuienMira, type QuienMira } from "@/lib/admin-reglas";
import { filtroALaVista } from "@/lib/consultas-publicas";
import { prisma } from "@/lib/db";
import { ZONA_HORARIA } from "@/lib/fechas";
import {
  armarMapaDeHorarios,
  armarSaldos,
  armarSerie,
  origenDelTablero,
  PERIODO_INICIAL,
  rangoDelTablero,
  sinAtenciones,
  sinTucus,
  totalDe,
  tucusEntregados,
  type CuentaDeTucus,
  type CuentaPorTipo,
  type DiasDelPeriodo,
  type MapaDeHorarios,
  type OrigenDelTablero,
  type RangoDelTablero,
  type RubroDeTucus,
  type TipoDeAtencion,
  type TramoDeLaSerie,
} from "@/lib/tablero";

/**
 * Las consultas de los tableros de la administración —Resumen, Datos, Tucus y
 * los gráficos de cada ficha— y las del comerciante.
 *
 * A diferencia de `/datos`, que es público, acá los números van exactos y
 * local por local. Por eso fuera de `/admin` sólo se usan las de la última
 * sección, `tableroDelLocal` y `semanaDelLocal`, y con el id del comercio que
 * da `contextoDelPanel`: cada comerciante ve lo suyo y nada más. El único
 * nombre de persona que sale es el de los últimos movimientos, ya pasado por
 * `nombreParaQuienMira`.
 *
 * Lo anulado no cuenta en ningún lado.
 *
 * Sólo servidor.
 */

/**
 * Un instante, listo para comparar contra una columna `timestamp` sin zona,
 * que Prisma guarda en UTC. Sin esto PostgreSQL lo convertiría con la zona de
 * la conexión, y en un servidor que no esté en UTC el período se correría.
 */
const enUtc = (fecha: Date) =>
  Prisma.sql`(${fecha}::timestamptz AT TIME ZONE 'UTC')`;

/** La hora de Tucumán de un instante guardado en UTC. */
const EN_TUCUMAN = Prisma.sql`("en" AT TIME ZONE 'UTC' AT TIME ZONE ${ZONA_HORARIA}::text)`;

/** Qué locales entran en una consulta. `c` es la tabla de comercios. */
const deOrigen = (esEjemplo: boolean) =>
  Prisma.sql`c."esEjemplo" = ${esEjemplo}`;
const deUnLocal = (id: string) => Prisma.sql`c."id" = ${id}::uuid`;

/** Todas las atenciones entre dos instantes: ver `TIPOS_DE_ATENCION`. */
function atenciones(
  locales: Prisma.Sql,
  { desde, hasta }: { desde: Date; hasta: Date },
): Prisma.Sql {
  return Prisma.sql`(
    SELECT a.*
    FROM (
      SELECT 'compra' AS "tipo", "usuarioId", "comercioId", "creadoEn" AS "en"
      FROM "compras_con_tucus"
      WHERE "anuladaEn" IS NULL
      UNION ALL
      SELECT 'visita', v."usuarioId", v."comercioId", v."creadoEn"
      FROM "visitas" v
      WHERE v."anuladaEn" IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM "compras_con_tucus" x
          WHERE x."usuarioId" = v."usuarioId"
            AND x."comercioId" = v."comercioId"
            AND x."creadoEn" = v."creadoEn"
            AND x."anuladaEn" IS NULL
        )
      UNION ALL
      SELECT 'canje', j."usuarioId", k."comercioId", j."canjeadoEn"
      FROM "canjes" j
      JOIN "cupones" k ON k."id" = j."cuponId"
      WHERE j."estado" = 'CANJEADO'
    ) a
    JOIN "comercios" c ON c."id" = a."comercioId"
    WHERE ${locales}
      AND a."en" >= ${enUtc(desde)}
      AND a."en" <= ${enUtc(hasta)}
  )`;
}

/**
 * Los Tucus que se movieron entre dos instantes: ver `RUBROS_DE_TUCUS`.
 *
 * Sale de las compras, las visitas y los canjes, y no de la libreta: ahí una
 * carga anulada son dos renglones, quizás de días distintos, y el gráfico
 * mostraría Tucus que al final nadie tuvo.
 */
function tucusMovidos(
  locales: Prisma.Sql,
  { desde, hasta }: { desde: Date; hasta: Date },
): Prisma.Sql {
  return Prisma.sql`(
    SELECT m."rubro", m."comercioId", m."en", m."tucus"
    FROM (
      SELECT 'compras' AS "rubro", "comercioId", "creadoEn" AS "en", "tucus"
      FROM "compras_con_tucus"
      WHERE "anuladaEn" IS NULL
      UNION ALL
      SELECT 'visitas', "comercioId", "creadoEn", "tucus"
      FROM "visitas"
      WHERE "anuladaEn" IS NULL
      UNION ALL
      SELECT 'usados', k."comercioId", j."canjeadoEn", j."tucusPorCanje"
      FROM "canjes" j
      JOIN "cupones" k ON k."id" = j."cuponId"
      WHERE j."estado" = 'CANJEADO' AND j."tucusPorCanje" IS NOT NULL
    ) m
    JOIN "comercios" c ON c."id" = m."comercioId"
    WHERE ${locales}
      AND m."en" >= ${enUtc(desde)}
      AND m."en" <= ${enUtc(hasta)}
  )`;
}

/** Cuántos renglones de la libreta se muestran. */
const ULTIMOS_MOVIMIENTOS = 5;

export interface MovimientoEnElTablero {
  id: string;
  usuarioId: string;
  /** Ya pasado por `nombreParaQuienMira`. */
  persona: string;
  local: string;
  cantidad: number;
  motivo: MotivoDeTucus;
  importeCentavos: number | null;
  creadoEn: Date;
}

export interface LocalEnElTablero {
  id: string;
  nombre: string;
  rubro: Rubro;
  cuenta: CuentaPorTipo;
  total: number;
}

export interface Tablero {
  origen: OrigenDelTablero;
  /** Hay locales reales y de ejemplo: se puede elegir cuáles mirar. */
  puedeElegirOrigen: boolean;
  rango: RangoDelTablero;
  atenciones: { actual: CuentaPorTipo; anterior: CuentaPorTipo };
  /** Personas distintas que pasaron por algún mostrador. */
  personas: { actual: number; anterior: number };
  localesAdheridos: number;
  localesConMovimiento: number;
  beneficiosALaVista: number;
  importeCentavos: number;
  tucus: {
    actual: CuentaDeTucus;
    anterior: CuentaDeTucus;
    /** Los que las personas tienen hoy para usar en estos locales. */
    enCirculacion: number;
    cuentasConSaldo: number;
    /** Los últimos renglones de la libreta, sean del período que sean. */
    movimientos: MovimientoEnElTablero[];
  };
  serie: TramoDeLaSerie[];
  horarios: MapaDeHorarios;
  /** De más a menos. Sólo los que tuvieron movimiento. */
  locales: LocalEnElTablero[];
  /** Todos los rubros con algún local adherido, aunque estén en cero. */
  rubros: Array<{ rubro: Rubro; total: number }>;
  /** Qué pasó con los códigos que se pidieron en el período. */
  codigos: {
    pedidos: number;
    canjeados: number;
    vigentes: number;
    vencidos: number;
    anulados: number;
  };
  beneficios: Array<{
    id: string;
    titulo: string;
    local: string;
    canjes: number;
  }>;
  postulaciones: {
    recibidas: number;
    esperando: number;
    aceptadas: number;
    rechazadas: number;
    /** Promedio de las contestadas en el período; `null` si no hubo. */
    horasHastaResponder: number | null;
  };
}

type FilaPorTipo = { tipo: TipoDeAtencion; cantidad: number };

function juntar(filas: readonly FilaPorTipo[]): CuentaPorTipo {
  const cuenta = sinAtenciones();
  for (const { tipo, cantidad } of filas) cuenta[tipo] += cantidad;
  return cuenta;
}

type FilaDeTucus = { rubro: RubroDeTucus; cantidad: number };

function juntarTucus(filas: readonly FilaDeTucus[]): CuentaDeTucus {
  const cuenta = sinTucus();
  for (const { rubro, cantidad } of filas) cuenta[rubro] += cantidad;
  return cuenta;
}

/** De qué locales se miran los números: ver `origenDelTablero`. */
async function elegirOrigen(pedido: string | undefined, quienMira: QuienMira) {
  const aprobados = await prisma.comercio.groupBy({
    by: ["esEjemplo"],
    where: { estado: "APROBADO" },
    _count: { _all: true },
  });
  const cuantos = (deEjemplo: boolean): number =>
    aprobados.find((grupo) => grupo.esEjemplo === deEjemplo)?._count._all ?? 0;

  return {
    cuantos,
    origen: origenDelTablero({
      pedido,
      hayReales: cuantos(false) > 0,
      esDemo: quienMira.esDemo,
    }),
    puedeElegirOrigen:
      !quienMira.esDemo && cuantos(false) > 0 && cuantos(true) > 0,
  };
}

export async function datosDelTablero({
  ahora,
  dias,
  origenPedido,
  quienMira,
}: {
  ahora: Date;
  dias: DiasDelPeriodo;
  origenPedido: string | undefined;
  quienMira: QuienMira;
}): Promise<Tablero> {
  const { origen, puedeElegirOrigen, cuantos } = await elegirOrigen(
    origenPedido,
    quienMira,
  );
  const esEjemplo = origen === "ejemplo";
  const rango = rangoDelTablero(ahora, dias);
  const actual = atenciones(deOrigen(esEjemplo), rango);
  const anterior = atenciones(deOrigen(esEjemplo), rango.anterior);

  const enElPeriodo = { gte: rango.desde, lte: rango.hasta };
  // Las cuentas ficticias usan el dominio reservado `.invalid`: es la misma
  // marca que `esCuentaFicticia`.
  const deInvitada: Prisma.PostulacionWhereInput = esEjemplo
    ? { email: { endsWith: ".invalid", mode: "insensitive" } }
    : { NOT: { email: { endsWith: ".invalid", mode: "insensitive" } } };

  const [
    porDia,
    tiposAntes,
    personasAhora,
    personasAntes,
    porHora,
    porLocal,
    rubrosAdheridos,
    beneficiosALaVista,
    compras,
    tucusPorDia,
    tucusAntes,
    saldos,
    cuentasConSaldo,
    movimientos,
    codigos,
    beneficios,
    recibidas,
    esperando,
    contestadas,
  ] = await Promise.all([
    prisma.$queryRaw<Array<FilaPorTipo & { dia: string }>>`
      SELECT "tipo", to_char(${EN_TUCUMAN}, 'YYYY-MM-DD') AS "dia",
             COUNT(*)::int AS "cantidad"
      FROM ${actual} t GROUP BY 1, 2`,
    prisma.$queryRaw<FilaPorTipo[]>`
      SELECT "tipo", COUNT(*)::int AS "cantidad"
      FROM ${anterior} t GROUP BY 1`,
    prisma.$queryRaw<Array<{ cantidad: number }>>`
      SELECT COUNT(DISTINCT "usuarioId")::int AS "cantidad" FROM ${actual} t`,
    prisma.$queryRaw<Array<{ cantidad: number }>>`
      SELECT COUNT(DISTINCT "usuarioId")::int AS "cantidad" FROM ${anterior} t`,
    prisma.$queryRaw<Array<{ dia: number; hora: number; cantidad: number }>>`
      SELECT EXTRACT(ISODOW FROM ${EN_TUCUMAN})::int AS "dia",
             EXTRACT(HOUR FROM ${EN_TUCUMAN})::int AS "hora",
             COUNT(*)::int AS "cantidad"
      FROM ${actual} t GROUP BY 1, 2`,
    prisma.$queryRaw<
      Array<
        FilaPorTipo & {
          id: string;
          nombre: string;
          rubro: Rubro;
          aprobado: boolean;
        }
      >
    >`
      SELECT l."id"::text AS "id", l."nombre", l."rubro"::text AS "rubro",
             l."estado" = 'APROBADO' AS "aprobado",
             t."tipo", COUNT(*)::int AS "cantidad"
      FROM ${actual} t JOIN "comercios" l ON l."id" = t."comercioId"
      GROUP BY l."id", t."tipo"`,
    prisma.comercio.groupBy({
      by: ["rubro"],
      where: { estado: "APROBADO", esEjemplo },
    }),
    prisma.cupon.count({
      where: {
        ...filtroALaVista(ahora),
        comercio: { estado: "APROBADO", esEjemplo },
      },
    }),
    prisma.compraConTucus.aggregate({
      where: { anuladaEn: null, creadoEn: enElPeriodo, comercio: { esEjemplo } },
      _sum: { importeCentavos: true },
    }),
    prisma.$queryRaw<Array<FilaDeTucus & { dia: string }>>`
      SELECT "rubro", to_char(${EN_TUCUMAN}, 'YYYY-MM-DD') AS "dia",
             SUM("tucus")::int AS "cantidad"
      FROM ${tucusMovidos(deOrigen(esEjemplo), rango)} t GROUP BY 1, 2`,
    prisma.$queryRaw<FilaDeTucus[]>`
      SELECT "rubro", SUM("tucus")::int AS "cantidad"
      FROM ${tucusMovidos(deOrigen(esEjemplo), rango.anterior)} t GROUP BY 1`,
    prisma.saldoDeTucus.aggregate({
      where: { comercio: { esEjemplo } },
      _sum: { saldo: true },
    }),
    prisma.usuario.count({
      where: {
        saldosDeTucus: { some: { saldo: { gt: 0 }, comercio: { esEjemplo } } },
      },
    }),
    prisma.movimientoDeTucus.findMany({
      where: { comercio: { esEjemplo } },
      orderBy: [{ creadoEn: "desc" }, { numero: "desc" }],
      take: ULTIMOS_MOVIMIENTOS,
      select: {
        id: true,
        usuarioId: true,
        cantidad: true,
        motivo: true,
        creadoEn: true,
        usuario: { select: { nombre: true, email: true } },
        comercio: { select: { nombre: true } },
        compra: { select: { importeCentavos: true } },
      },
    }),
    // Un código que nadie usó sigue diciendo EMITIDO después de vencer: lo que
    // decide es su fecha.
    prisma.$queryRaw<
      Array<{ final: keyof Tablero["codigos"]; cantidad: number }>
    >`
      SELECT CASE
               WHEN j."estado" = 'CANJEADO' THEN 'canjeados'
               WHEN j."estado" = 'ANULADO' THEN 'anulados'
               WHEN j."estado" = 'EMITIDO' AND j."expiraEn" > ${enUtc(ahora)}
                 THEN 'vigentes'
               ELSE 'vencidos'
             END AS "final",
             COUNT(*)::int AS "cantidad"
      FROM "canjes" j
      JOIN "cupones" k ON k."id" = j."cuponId"
      JOIN "comercios" c ON c."id" = k."comercioId"
      WHERE c."esEjemplo" = ${esEjemplo}
        AND j."emitidoEn" >= ${enUtc(rango.desde)}
        AND j."emitidoEn" <= ${enUtc(rango.hasta)}
      GROUP BY 1`,
    prisma.$queryRaw<Tablero["beneficios"]>`
      SELECT k."id"::text AS "id", k."titulo", c."nombre" AS "local",
             COUNT(*)::int AS "canjes"
      FROM "canjes" j
      JOIN "cupones" k ON k."id" = j."cuponId"
      JOIN "comercios" c ON c."id" = k."comercioId"
      WHERE j."estado" = 'CANJEADO' AND c."esEjemplo" = ${esEjemplo}
        AND j."canjeadoEn" >= ${enUtc(rango.desde)}
        AND j."canjeadoEn" <= ${enUtc(rango.hasta)}
      GROUP BY k."id", c."nombre"
      ORDER BY 4 DESC, k."titulo" ASC
      LIMIT 5`,
    prisma.postulacion.count({ where: { ...deInvitada, creadoEn: enElPeriodo } }),
    prisma.postulacion.count({ where: { ...deInvitada, estado: "PENDIENTE" } }),
    prisma.postulacion.findMany({
      where: {
        ...deInvitada,
        estado: { in: ["ACEPTADA", "RECHAZADA"] },
        revisadoEn: enElPeriodo,
      },
      select: { estado: true, creadoEn: true, revisadoEn: true },
    }),
  ]);

  const locales = new Map<string, LocalEnElTablero>();
  const conMovimiento = new Set<string>();
  const porRubro = new Map<Rubro, number>(
    rubrosAdheridos.map(({ rubro }) => [rubro, 0]),
  );
  for (const { id, nombre, rubro, aprobado, tipo, cantidad } of porLocal) {
    const local = locales.get(id) ?? {
      id,
      nombre,
      rubro,
      cuenta: sinAtenciones(),
      total: 0,
    };
    local.cuenta[tipo] += cantidad;
    local.total += cantidad;
    locales.set(id, local);
    if (aprobado) conMovimiento.add(id);
    porRubro.set(rubro, (porRubro.get(rubro) ?? 0) + cantidad);
  }

  const finales = new Map(codigos.map((fila) => [fila.final, fila.cantidad]));
  const horas = contestadas.flatMap(({ creadoEn, revisadoEn }) =>
    revisadoEn ? [(revisadoEn.getTime() - creadoEn.getTime()) / 3_600_000] : [],
  );

  return {
    origen,
    puedeElegirOrigen,
    rango,
    atenciones: { actual: juntar(porDia), anterior: juntar(tiposAntes) },
    personas: {
      actual: personasAhora[0]?.cantidad ?? 0,
      anterior: personasAntes[0]?.cantidad ?? 0,
    },
    localesAdheridos: cuantos(esEjemplo),
    localesConMovimiento: conMovimiento.size,
    beneficiosALaVista,
    importeCentavos: compras._sum.importeCentavos ?? 0,
    tucus: {
      actual: juntarTucus(tucusPorDia),
      anterior: juntarTucus(tucusAntes),
      enCirculacion: saldos._sum.saldo ?? 0,
      cuentasConSaldo,
      movimientos: movimientos.map(
        ({ usuario, comercio, compra, ...renglon }) => ({
          ...renglon,
          persona: nombreParaQuienMira(quienMira, usuario),
          local: comercio?.nombre ?? "",
          importeCentavos: compra?.importeCentavos ?? null,
        }),
      ),
    },
    serie: armarSerie(porDia, rango, tucusPorDia),
    horarios: armarMapaDeHorarios(porHora),
    locales: [...locales.values()].sort(
      (a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"),
    ),
    rubros: [...porRubro]
      .map(([rubro, total]) => ({ rubro, total }))
      .sort((a, b) => b.total - a.total || a.rubro.localeCompare(b.rubro)),
    codigos: {
      pedidos: codigos.reduce((suma, fila) => suma + fila.cantidad, 0),
      canjeados: finales.get("canjeados") ?? 0,
      vigentes: finales.get("vigentes") ?? 0,
      vencidos: finales.get("vencidos") ?? 0,
      anulados: finales.get("anulados") ?? 0,
    },
    beneficios,
    postulaciones: {
      recibidas,
      esperando,
      aceptadas: contestadas.filter((p) => p.estado === "ACEPTADA").length,
      rechazadas: contestadas.filter((p) => p.estado === "RECHAZADA").length,
      horasHastaResponder: horas.length
        ? horas.reduce((suma, h) => suma + h, 0) / horas.length
        : null,
    },
  };
}

// --------------------------------------------------------------------------
// El tablero de Tucus
// --------------------------------------------------------------------------

export interface TucusDeUnLocal {
  id: string;
  nombre: string;
  total: CuentaDeTucus;
  /** Lo mismo, repartido en las columnas de la serie. */
  porTramo: CuentaDeTucus[];
}

export interface TableroDeTucus {
  origen: OrigenDelTablero;
  puedeElegirOrigen: boolean;
  enCirculacion: number;
  cuentasConSaldo: number;
  actual: CuentaDeTucus;
  anterior: CuentaDeTucus;
  compras: { actual: number; anterior: number; importeCentavos: number };
  visitas: number;
  serie: TramoDeLaSerie[];
  /** Los Tucus en circulación al cerrar cada tramo de la serie. */
  saldos: number[];
  /** De más entregados a menos. Sólo los que movieron Tucus. */
  locales: TucusDeUnLocal[];
}

/** Cuánto cambió la libreta cada día. Las anulaciones restan el día que se hicieron. */
const cambiosPorDia = (cuales: Prisma.Sql, desde: Date) =>
  prisma.$queryRaw<Array<{ dia: string; cantidad: number }>>`
    SELECT to_char(${EN_TUCUMAN}, 'YYYY-MM-DD') AS "dia",
           SUM("cantidad")::int AS "cantidad"
    FROM (
      SELECT m."creadoEn" AS "en", m."cantidad"
      FROM "movimientos_de_tucus" m
      LEFT JOIN "comercios" c ON c."id" = m."comercioId"
      WHERE ${cuales} AND m."creadoEn" >= ${enUtc(desde)}
    ) t GROUP BY 1`;

export async function tableroDeTucus({
  ahora,
  dias,
  origenPedido,
  quienMira,
}: {
  ahora: Date;
  dias: DiasDelPeriodo;
  origenPedido: string | undefined;
  quienMira: QuienMira;
}): Promise<TableroDeTucus> {
  const { origen, puedeElegirOrigen } = await elegirOrigen(
    origenPedido,
    quienMira,
  );
  const esEjemplo = origen === "ejemplo";
  const locales = deOrigen(esEjemplo);
  const rango = rangoDelTablero(ahora, dias);
  const vigentesEntre = ({ desde, hasta }: { desde: Date; hasta: Date }) => ({
    anuladaEn: null,
    creadoEn: { gte: desde, lte: hasta },
    comercio: { esEjemplo },
  });

  const [filas, antes, cambios, saldos, cuentasConSaldo, compras, comprasAntes, visitas] =
    await Promise.all([
      prisma.$queryRaw<
        Array<FilaDeTucus & { dia: string; id: string; nombre: string }>
      >`
        SELECT l."id"::text AS "id", l."nombre", t."rubro",
               to_char(${EN_TUCUMAN}, 'YYYY-MM-DD') AS "dia",
               SUM(t."tucus")::int AS "cantidad"
        FROM ${tucusMovidos(locales, rango)} t
        JOIN "comercios" l ON l."id" = t."comercioId"
        GROUP BY l."id", t."rubro", 4`,
      prisma.$queryRaw<FilaDeTucus[]>`
        SELECT "rubro", SUM("tucus")::int AS "cantidad"
        FROM ${tucusMovidos(locales, rango.anterior)} t GROUP BY 1`,
      cambiosPorDia(locales, rango.desde),
      prisma.saldoDeTucus.aggregate({
        where: { comercio: { esEjemplo } },
        _sum: { saldo: true },
      }),
      prisma.usuario.count({
        where: {
          saldosDeTucus: { some: { saldo: { gt: 0 }, comercio: { esEjemplo } } },
        },
      }),
      prisma.compraConTucus.aggregate({
        where: vigentesEntre(rango),
        _count: { _all: true },
        _sum: { importeCentavos: true },
      }),
      prisma.compraConTucus.count({ where: vigentesEntre(rango.anterior) }),
      prisma.visita.count({ where: vigentesEntre(rango) }),
    ]);

  const porLocal = new Map<string, typeof filas>();
  for (const fila of filas) {
    porLocal.set(fila.id, [...(porLocal.get(fila.id) ?? []), fila]);
  }
  const enCirculacion = saldos._sum.saldo ?? 0;

  return {
    origen,
    puedeElegirOrigen,
    enCirculacion,
    cuentasConSaldo,
    actual: juntarTucus(filas),
    anterior: juntarTucus(antes),
    compras: {
      actual: compras._count._all,
      anterior: comprasAntes,
      importeCentavos: compras._sum.importeCentavos ?? 0,
    },
    visitas,
    serie: armarSerie([], rango, filas),
    saldos: armarSaldos(cambios, rango, enCirculacion),
    locales: [...porLocal]
      .map(([id, suyas]) => ({
        id,
        nombre: suyas[0]?.nombre ?? "",
        total: juntarTucus(suyas),
        porTramo: armarSerie([], rango, suyas).map(({ tucus }) => tucus),
      }))
      .sort(
        (a, b) =>
          tucusEntregados(b.total) - tucusEntregados(a.total) ||
          a.nombre.localeCompare(b.nombre, "es"),
      ),
  };
}

// --------------------------------------------------------------------------
// Los gráficos de una ficha: siempre los últimos 30 días
// --------------------------------------------------------------------------

/**
 * Lo que movió un local, día por día. `null` si quien mira es el
 * administrador de demostración y el local es de verdad.
 */
export async function serieDelLocal(
  local: { id: string; esEjemplo: boolean },
  ahora: Date,
  quienMira: QuienMira,
): Promise<TramoDeLaSerie[] | null> {
  if (quienMira.esDemo && !local.esEjemplo) return null;
  const rango = rangoDelTablero(ahora, PERIODO_INICIAL);
  const [deAtenciones, deTucus] = await Promise.all([
    atencionesPorDia(local.id, rango),
    tucusPorDia(local.id, rango),
  ]);
  return armarSerie(deAtenciones, rango, deTucus);
}

const atencionesPorDia = (id: string, rango: RangoDelTablero) =>
  prisma.$queryRaw<Array<FilaPorTipo & { dia: string }>>`
    SELECT "tipo", to_char(${EN_TUCUMAN}, 'YYYY-MM-DD') AS "dia",
           COUNT(*)::int AS "cantidad"
    FROM ${atenciones(deUnLocal(id), rango)} t GROUP BY 1, 2`;

const tucusPorDia = (id: string, rango: RangoDelTablero) =>
  prisma.$queryRaw<Array<FilaDeTucus & { dia: string }>>`
    SELECT "rubro", to_char(${EN_TUCUMAN}, 'YYYY-MM-DD') AS "dia",
           SUM("tucus")::int AS "cantidad"
    FROM ${tucusMovidos(deUnLocal(id), rango)} t GROUP BY 1, 2`;

/**
 * Cómo fue cambiando el saldo de una cuenta. Quién la puede ver lo decide
 * `fichaDeTucus`, que se llama antes.
 */
export async function saldosDeLaCuenta(
  cuenta: { id: string; saldo: number },
  ahora: Date,
): Promise<{ serie: TramoDeLaSerie[]; saldos: number[] }> {
  const rango = rangoDelTablero(ahora, PERIODO_INICIAL);
  const cambios = await cambiosPorDia(
    Prisma.sql`m."usuarioId" = ${cuenta.id}::uuid`,
    rango.desde,
  );
  return {
    serie: armarSerie([], rango),
    saldos: armarSaldos(cambios, rango, cuenta.saldo),
  };
}

// --------------------------------------------------------------------------
// Lo que ve cada comerciante de su propio local
// --------------------------------------------------------------------------

export interface TableroDelLocal {
  rango: RangoDelTablero;
  atenciones: { actual: CuentaPorTipo; anterior: CuentaPorTipo };
  clientes: {
    /** Personas distintas que atendió. */
    actual: number;
    anterior: number;
    /** De las de ahora, las que nunca habían pasado por este local. */
    nuevos: number;
  };
  importeCentavos: number;
  tucus: {
    actual: CuentaDeTucus;
    /** Los que sus clientes tienen hoy para usar. */
    enCirculacion: number;
    cuentasConSaldo: number;
  };
  serie: TramoDeLaSerie[];
  horarios: MapaDeHorarios;
  /** Los más canjeados del período. */
  beneficios: Array<{ id: string; titulo: string; canjes: number }>;
}

/** El tablero de un comerciante. `comercioId` sale de su sesión. */
export async function tableroDelLocal(
  comercioId: string,
  ahora: Date,
  dias: DiasDelPeriodo,
): Promise<TableroDelLocal> {
  const rango = rangoDelTablero(ahora, dias);
  const suyo = deUnLocal(comercioId);
  const actual = atenciones(suyo, rango);
  const anterior = atenciones(suyo, rango.anterior);
  const desdeSiempre = atenciones(suyo, { desde: new Date(0), hasta: rango.hasta });

  const [
    porDia,
    tiposAntes,
    clientesAhora,
    clientesAntes,
    nuevos,
    porHora,
    compras,
    deTucus,
    saldos,
    beneficios,
  ] = await Promise.all([
    atencionesPorDia(comercioId, rango),
    prisma.$queryRaw<FilaPorTipo[]>`
      SELECT "tipo", COUNT(*)::int AS "cantidad"
      FROM ${anterior} t GROUP BY 1`,
    prisma.$queryRaw<Array<{ cantidad: number }>>`
      SELECT COUNT(DISTINCT "usuarioId")::int AS "cantidad" FROM ${actual} t`,
    prisma.$queryRaw<Array<{ cantidad: number }>>`
      SELECT COUNT(DISTINCT "usuarioId")::int AS "cantidad" FROM ${anterior} t`,
    prisma.$queryRaw<Array<{ cantidad: number }>>`
      SELECT COUNT(*)::int AS "cantidad" FROM (
        SELECT "usuarioId" FROM ${desdeSiempre} t
        GROUP BY 1 HAVING MIN("en") >= ${enUtc(rango.desde)}
      ) n`,
    prisma.$queryRaw<Array<{ dia: number; hora: number; cantidad: number }>>`
      SELECT EXTRACT(ISODOW FROM ${EN_TUCUMAN})::int AS "dia",
             EXTRACT(HOUR FROM ${EN_TUCUMAN})::int AS "hora",
             COUNT(*)::int AS "cantidad"
      FROM ${actual} t GROUP BY 1, 2`,
    prisma.compraConTucus.aggregate({
      where: {
        comercioId,
        anuladaEn: null,
        creadoEn: { gte: rango.desde, lte: rango.hasta },
      },
      _sum: { importeCentavos: true },
    }),
    tucusPorDia(comercioId, rango),
    prisma.saldoDeTucus.aggregate({
      where: { comercioId, saldo: { gt: 0 } },
      _sum: { saldo: true },
      _count: { _all: true },
    }),
    prisma.$queryRaw<TableroDelLocal["beneficios"]>`
      SELECT k."id"::text AS "id", k."titulo", COUNT(*)::int AS "canjes"
      FROM "canjes" j
      JOIN "cupones" k ON k."id" = j."cuponId"
      WHERE j."estado" = 'CANJEADO' AND k."comercioId" = ${comercioId}::uuid
        AND j."canjeadoEn" >= ${enUtc(rango.desde)}
        AND j."canjeadoEn" <= ${enUtc(rango.hasta)}
      GROUP BY k."id"
      ORDER BY 3 DESC, k."titulo" ASC
      LIMIT 5`,
  ]);

  return {
    rango,
    atenciones: { actual: juntar(porDia), anterior: juntar(tiposAntes) },
    clientes: {
      actual: clientesAhora[0]?.cantidad ?? 0,
      anterior: clientesAntes[0]?.cantidad ?? 0,
      nuevos: nuevos[0]?.cantidad ?? 0,
    },
    importeCentavos: compras._sum.importeCentavos ?? 0,
    tucus: {
      actual: juntarTucus(deTucus),
      enCirculacion: saldos._sum.saldo ?? 0,
      cuentasConSaldo: saldos._count._all,
    },
    serie: armarSerie(porDia, rango, deTucus),
    horarios: armarMapaDeHorarios(porHora),
    beneficios,
  };
}

/** Los últimos 7 días de un local, para el Inicio del comerciante. */
export async function semanaDelLocal(
  comercioId: string,
  ahora: Date,
): Promise<{ total: number; anterior: number; serie: TramoDeLaSerie[] }> {
  const rango = rangoDelTablero(ahora, 7);
  const [porDia, antes] = await Promise.all([
    atencionesPorDia(comercioId, rango),
    prisma.$queryRaw<Array<{ cantidad: number }>>`
      SELECT COUNT(*)::int AS "cantidad"
      FROM ${atenciones(deUnLocal(comercioId), rango.anterior)} t`,
  ]);
  return {
    total: totalDe(juntar(porDia)),
    anterior: antes[0]?.cantidad ?? 0,
    serie: armarSerie(porDia, rango),
  };
}
