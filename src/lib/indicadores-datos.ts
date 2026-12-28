import { Prisma, type Rubro } from "@prisma/client";

import { filtroALaVista } from "@/lib/consultas-publicas";
import { prisma } from "@/lib/db";
import {
  cifraPublica,
  origenDeLosDatos,
  type CifraPublica,
  type OrigenDeLosDatos,
} from "@/lib/indicadores";
import { desdeHaceDias } from "@/lib/tablero";

/**
 * Los indicadores públicos de `/datos`.
 *
 * Tres reglas, y las tres son la promesa del documento municipal —«la
 * información individual de clientes y negocios se mantiene bajo acceso
 * restringido»— hecha consulta:
 *
 *  · **Sólo cuentas.** De acá no sale ningún nombre, ni de personas ni de
 *    locales: nada de la tabla `usuarios`, y de los comercios sólo cuántos hay
 *    y de qué rubro. No hay «el cupón más usado» ni «el local con más canjes»:
 *    eso es el número de un negocio, no un agregado.
 *  · **Los conteos de actividad chicos se tapan** (`cifraPublica`): de 1 a 4
 *    canjes se publica «menos de 5». El valor real no sale de esta función.
 *  · **No se mezclan ejemplos con comercios reales** (`origenDeLosDatos`).
 *    Mientras todo lo aprobado sea de ejemplo, los números salen de ahí y la
 *    página lo avisa; en cuanto hay un comercio real, los de ejemplo dejan de
 *    contar en todo.
 *
 * Un canje «cuenta» si está CANJEADO: confirmado en el mostrador y no anulado.
 * Los códigos que nadie usó no son canjes.
 *
 * Sólo servidor.
 */

export interface IndicadoresPublicos {
  origen: OrigenDeLosDatos;
  /** Comercios aprobados. Son públicos uno por uno en `/locales`: va exacto. */
  comerciosAdheridos: number;
  /** Cupones que se pueden pedir ahora. También públicos: va exacto. */
  beneficiosALaVista: number;
  canjesTotales: CifraPublica;
  canjesUltimos30: CifraPublica;
  /**
   * Canjes por rubro, sólo de los rubros con algún comercio adherido, del que
   * más tiene al que menos. Vacío si todavía no hubo ningún canje.
   */
  canjesPorRubro: Array<{ rubro: Rubro; canjes: CifraPublica }>;
}

export async function indicadoresPublicos(
  ahora: Date,
): Promise<IndicadoresPublicos> {
  const aprobados = await prisma.comercio.groupBy({
    by: ["esEjemplo"],
    where: { estado: "APROBADO" },
    _count: { _all: true },
  });

  const cuantos = (deEjemplo: boolean): number =>
    aprobados.find((grupo) => grupo.esEjemplo === deEjemplo)?._count._all ?? 0;

  const origen = origenDeLosDatos({
    reales: cuantos(false),
    deEjemplo: cuantos(true),
  });

  if (origen === "vacio") {
    return {
      origen,
      comerciosAdheridos: 0,
      beneficiosALaVista: 0,
      canjesTotales: cifraPublica(0),
      canjesUltimos30: cifraPublica(0),
      canjesPorRubro: [],
    };
  }

  // De acá para abajo, todo sale de un solo conjunto de comercios: los de
  // ejemplo o los reales, nunca los dos.
  const esEjemplo = origen === "ejemplos";
  const canjeado: Prisma.CanjeWhereInput = {
    estado: "CANJEADO",
    cupon: { comercio: { esEjemplo } },
  };

  const [beneficiosALaVista, totales, ultimos30, rubrosAdheridos, porRubro] =
    await Promise.all([
      prisma.cupon.count({
        where: {
          ...filtroALaVista(ahora),
          comercio: { estado: "APROBADO", esEjemplo },
        },
      }),
      prisma.canje.count({ where: canjeado }),
      prisma.canje.count({
        where: {
          ...canjeado,
          canjeadoEn: { gte: desdeHaceDias(ahora, 30) },
        },
      }),
      prisma.comercio.groupBy({
        by: ["rubro"],
        where: { estado: "APROBADO", esEjemplo },
      }),
      // Agrupar canjes por el rubro de su comercio cruza dos relaciones, que
      // `groupBy` no sabe hacer. Los valores van como parámetros.
      prisma.$queryRaw<Array<{ rubro: Rubro; cantidad: number }>>`
        SELECT c."rubro"::text AS "rubro", COUNT(*)::int AS "cantidad"
        FROM "canjes" j
        JOIN "cupones" k ON k."id" = j."cuponId"
        JOIN "comercios" c ON c."id" = k."comercioId"
        WHERE j."estado" = 'CANJEADO' AND c."esEjemplo" = ${esEjemplo}
        GROUP BY c."rubro"
      `,
    ]);

  const cantidadDe = new Map(porRubro.map((fila) => [fila.rubro, fila.cantidad]));

  // Entran los rubros con algún comercio adherido —aunque tengan cero
  // canjes: «Hogar: 0» es información— y los que tuvieron canjes aunque su
  // comercio ya no esté, para que las barras sumen el total.
  const rubros = new Set<Rubro>([
    ...rubrosAdheridos.map((grupo) => grupo.rubro),
    ...cantidadDe.keys(),
  ]);

  const canjesPorRubro =
    totales === 0
      ? []
      : [...rubros]
          .map((rubro) => ({
            rubro,
            canjes: cifraPublica(cantidadDe.get(rubro) ?? 0),
          }))
          // Se ordena por lo que se publica, no por el valor real: si dos
          // rubros tapados salieran en orden de tamaño, el orden contaría lo
          // que el «menos de 5» calla. Los tapados van juntos, entre los
          // exactos y los ceros, y entre ellos por nombre.
          .sort(
            (a, b) =>
              (b.canjes.valor ?? 0.5) - (a.canjes.valor ?? 0.5) ||
              a.rubro.localeCompare(b.rubro),
          );

  return {
    origen,
    comerciosAdheridos: cuantos(esEjemplo),
    beneficiosALaVista,
    canjesTotales: cifraPublica(totales),
    canjesUltimos30: cifraPublica(ultimos30),
    canjesPorRubro,
  };
}
