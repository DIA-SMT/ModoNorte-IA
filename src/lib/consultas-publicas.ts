import { cache } from "react";
import type { Planta, Prisma, Rubro } from "@prisma/client";

import { prisma } from "@/lib/db";
import { esSlug, esUuid } from "@/lib/filtros-publicos";
import { paginar } from "@/lib/paginacion";

/**
 * Lo que puede ver un visitante sin sesión, y nada más.
 *
 * Todas las consultas de las páginas públicas (`/beneficios`, `/locales` y sus
 * detalles) pasan por acá. Tres reglas, y las tres son de seguridad:
 *
 *  · **Sólo comercios APROBADO.** Un alta pendiente o rechazada no se publica,
 *    ni ella ni sus cupones. El filtro está en cada consulta, no en la pantalla.
 *  · **`select` explícito, nunca `include`.** Un `include` trae la fila entera,
 *    y la fila de un comercio tiene el CUIT, el responsable y el motivo de un
 *    rechazo. Con `select`, una columna nueva en el esquema no se publica sola:
 *    hay que venir a agregarla acá. Lo que se puede mostrar está en las dos
 *    constantes de abajo.
 *  · **Lo que viene de la URL se valida antes de ir a la base.** Un id que no
 *    es UUID devuelve `null` —y la página responde 404—, no un error de Prisma.
 *
 * Este módulo sólo corre en el servidor: importa el cliente de la base. No
 * lleva `import "server-only"` porque el repositorio no tiene ese paquete; no
 * hay que importarlo desde un componente de cliente.
 */

// --------------------------------------------------------------------------
// Qué columnas son públicas
// --------------------------------------------------------------------------

/**
 * Lo que se muestra de un local en una tarjeta o al pie de un cupón.
 *
 * No están, a propósito: `id`, `usuarioId`, `responsable`, `cuit`, `email`,
 * `estado`, `motivoRechazo`, `revisadoEn`, `revisadoPorId` ni nada de la tabla
 * `usuarios`. `esEjemplo` sí: es lo que permite avisar en pantalla que el local
 * no existe.
 */
const COMERCIO_EN_TARJETA = {
  slug: true,
  nombre: true,
  rubro: true,
  planta: true,
  numeroLocal: true,
  horarios: true,
  logo: true,
  esEjemplo: true,
} satisfies Prisma.ComercioSelect;

/** Lo anterior más lo que lleva la página propia del local. */
const COMERCIO_EN_FICHA = {
  ...COMERCIO_EN_TARJETA,
  descripcion: true,
  imagenPortada: true,
  whatsapp: true,
  telefono: true,
  instagram: true,
  sitioWeb: true,
} satisfies Prisma.ComercioSelect;

/**
 * Lo que se muestra de un cupón.
 *
 * `estado`, `pausadoPorAdmin` y `canjesRealizados` salen porque son lo que
 * necesita `estadoPublicoDelCupon` (src/lib/cupones.ts) para decidir qué
 * cartel poner. No está `motivoPausa`: por qué se pausó un cupón es entre el
 * comerciante y la Municipalidad.
 */
const CUPON_PUBLICO = {
  id: true,
  titulo: true,
  detalle: true,
  sello: true,
  condiciones: true,
  vigenteDesde: true,
  vigenteHasta: true,
  diasYHorarios: true,
  cupoTotal: true,
  limitePorUsuario: true,
  estado: true,
  pausadoPorAdmin: true,
  canjesRealizados: true,
  tucusPorCanje: true,
} satisfies Prisma.CuponSelect;

const CUPON_CON_COMERCIO = {
  ...CUPON_PUBLICO,
  // Para cruzarlo con los saldos de la billetera. No es un secreto: la app
  // ya lleva a cada local por su id.
  comercioId: true,
  comercio: { select: COMERCIO_EN_TARJETA },
} satisfies Prisma.CuponSelect;

export type ComercioEnTarjeta = Prisma.ComercioGetPayload<{
  select: typeof COMERCIO_EN_TARJETA;
}>;

export type CuponPublico = Prisma.CuponGetPayload<{
  select: typeof CUPON_PUBLICO;
}>;

export type CuponConComercio = Prisma.CuponGetPayload<{
  select: typeof CUPON_CON_COMERCIO;
}>;

/** Un local en el directorio: sus datos y cuántos beneficios tiene a la vista. */
export type ComercioEnDirectorio = ComercioEnTarjeta & {
  cuponesALaVista: number;
};

/** La página de un local: su ficha y sus cupones a la vista. */
export type ComercioConCupones = Prisma.ComercioGetPayload<{
  select: typeof COMERCIO_EN_FICHA;
}> & { cupones: CuponPublico[] };

// --------------------------------------------------------------------------
// La regla de «a la vista», en SQL
// --------------------------------------------------------------------------

/**
 * Los cupones que se pueden pedir en este instante.
 *
 * Es `estadoPublicoDelCupon(cupon, ahora) === "vigente"` (src/lib/cupones.ts)
 * escrito como filtro, para que lo resuelva la base con el índice
 * `[estado, vigenteHasta]` en vez de traer todo y descartar acá. **Las dos
 * tienen que decir lo mismo**: quien cambie una cambia la otra.
 *
 * El cupo compara dos columnas de la misma fila (`canjesRealizados <
 * cupoTotal`), que en Prisma se escribe con una referencia de campo.
 *
 * No incluye la condición del comercio aprobado: va aparte porque según la
 * consulta se escribe sobre la relación o ya viene dada por el comercio padre.
 *
 * Se exporta para que el panel municipal y los indicadores de `/datos` cuenten
 * «a la vista» con esta misma regla y no con una tercera copia.
 */
export function filtroALaVista(ahora: Date): Prisma.CuponWhereInput {
  return {
    estado: "PUBLICADO",
    pausadoPorAdmin: false,
    vigenteDesde: { lte: ahora },
    vigenteHasta: { gte: ahora },
    OR: [
      { cupoTotal: null },
      { canjesRealizados: { lt: prisma.cupon.fields.cupoTotal } },
    ],
  };
}

/**
 * Qué cupones con precio en Tucus puede ver alguien. Los de regalo los ve
 * todo el mundo; los que se pagan con Tucus, sólo quien ya tiene Tucus de ese
 * local —es su premio por ser cliente—. Sin cuenta (el sitio público), sólo
 * los de regalo.
 */
export function filtroDePrecio(usuarioId: string | null): Prisma.CuponWhereInput {
  if (!usuarioId) return { tucusPorCanje: null };
  return {
    OR: [
      { tucusPorCanje: null },
      { comercio: { saldosDeTucus: { some: { usuarioId } } } },
    ],
  };
}

/** `contains` sin distinguir mayúsculas. Sí distingue tildes: «cafe» no
 *  encuentra «café». Arreglarlo pide la extensión `unaccent` de PostgreSQL. */
function contiene(texto: string) {
  return { contains: texto, mode: "insensitive" as const };
}

// --------------------------------------------------------------------------
// Cupones
// --------------------------------------------------------------------------

/** Cuántas tarjetas entran en una página de los listados públicos. */
export const POR_PAGINA = 12;

export interface ListadoDeCupones {
  cupones: CuponConComercio[];
  total: number;
  pagina: number;
  paginas: number;
}

/**
 * Los cupones a la vista, de comercios aprobados, del más nuevo al más viejo.
 *
 * `q` tiene que venir ya saneado por `leerBusqueda`, y `rubro` validado por
 * `leerRubro` (src/lib/filtros-publicos.ts). Busca en el título y el detalle
 * del cupón y en el nombre del local: quien escribe «fiambrería» espera los
 * cupones de la fiambrería aunque ninguno lo diga en el título.
 */
export async function listarCuponesALaVista({
  rubro,
  q = "",
  pagina = 1,
  ahora = new Date(),
  usuarioId = null,
}: {
  rubro?: Rubro;
  q?: string;
  pagina?: number;
  ahora?: Date;
  /** Quién mira, en la billetera: suma los cupones con Tucus de sus locales. */
  usuarioId?: string | null;
} = {}): Promise<ListadoDeCupones> {
  const donde: Prisma.CuponWhereInput = {
    AND: [
      filtroALaVista(ahora),
      filtroDePrecio(usuarioId),
      { comercio: { estado: "APROBADO", ...(rubro ? { rubro } : {}) } },
      q
        ? {
            OR: [
              { titulo: contiene(q) },
              { detalle: contiene(q) },
              { comercio: { nombre: contiene(q) } },
            ],
          }
        : {},
    ],
  };

  // Primero el total: hace falta para acotar la página pedida a las que hay.
  const total = await prisma.cupon.count({ where: donde });
  const paginado = paginar(total, pagina, POR_PAGINA);

  const cupones = await prisma.cupon.findMany({
    where: donde,
    select: CUPON_CON_COMERCIO,
    // El `id` desempata: sin un orden total, una fila puede salir en dos
    // páginas y otra en ninguna.
    orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  return {
    cupones,
    total,
    pagina: paginado.pagina,
    paginas: paginado.paginas,
  };
}

/**
 * Un cupón con su local, para la página de detalle. `null` si no hay nada que
 * mostrar: el id no es un UUID, el cupón no existe, es un borrador o está
 * finalizado, o su comercio no está aprobado.
 *
 * A diferencia del listado, **no** exige que esté a la vista: un cupón vencido,
 * agotado, pausado o que todavía no empezó tiene página, con un cartel que lo
 * dice. Quien guardó el enlace merece saber qué pasó en vez de un 404. Cuál de
 * esos estados es lo decide `estadoPublicoDelCupon`, en la página.
 *
 * Va con `cache` porque lo piden dos en el mismo render —`generateMetadata` y
 * la página— y así es una sola consulta.
 */
export const obtenerCuponPublico = cache(
  async (id: string): Promise<CuponConComercio | null> => {
    if (!esUuid(id)) return null;

    return prisma.cupon.findFirst({
      where: {
        id: id.toLowerCase(),
        estado: { in: ["PUBLICADO", "PAUSADO"] },
        comercio: { estado: "APROBADO" },
      },
      select: CUPON_CON_COMERCIO,
    });
  },
);

// --------------------------------------------------------------------------
// Comercios
// --------------------------------------------------------------------------

export interface ListadoDeComercios {
  comercios: ComercioEnDirectorio[];
  total: number;
  pagina: number;
  paginas: number;
}

/**
 * Los locales aprobados, por nombre, con cuántos cupones a la vista tiene cada
 * uno. La cuenta la hace la base en la misma consulta.
 *
 * `q` busca en el nombre y la descripción. Igual que en los cupones, los
 * filtros tienen que llegar ya validados.
 */
export async function listarComerciosAprobados({
  rubro,
  planta,
  q = "",
  pagina = 1,
  ahora = new Date(),
}: {
  rubro?: Rubro;
  planta?: Planta;
  q?: string;
  pagina?: number;
  ahora?: Date;
} = {}): Promise<ListadoDeComercios> {
  const donde: Prisma.ComercioWhereInput = {
    estado: "APROBADO",
    ...(rubro ? { rubro } : {}),
    ...(planta ? { planta } : {}),
    ...(q
      ? { OR: [{ nombre: contiene(q) }, { descripcion: contiene(q) }] }
      : {}),
  };

  const total = await prisma.comercio.count({ where: donde });
  const paginado = paginar(total, pagina, POR_PAGINA);

  const filas = await prisma.comercio.findMany({
    where: donde,
    select: {
      ...COMERCIO_EN_TARJETA,
      _count: { select: { cupones: { where: filtroALaVista(ahora) } } },
    },
    orderBy: [{ nombre: "asc" }, { slug: "asc" }],
    skip: paginado.salto,
    take: paginado.porPagina,
  });

  return {
    comercios: filas.map(({ _count, ...comercio }) => ({
      ...comercio,
      cuponesALaVista: _count.cupones,
    })),
    total,
    pagina: paginado.pagina,
    paginas: paginado.paginas,
  };
}

/** Un local no muestra más cupones que éstos en su página. Hoy tienen uno o
 *  dos; el tope es para que una página no crezca sin límite. */
const MAXIMO_DE_CUPONES_POR_LOCAL = 24;

/**
 * Un local aprobado con sus cupones a la vista, para su página. `null` si el
 * slug no tiene forma de slug, no existe o el comercio no está aprobado: desde
 * afuera las tres cosas se ven igual, un 404, y así no se puede averiguar si
 * hay un alta pendiente probando direcciones.
 *
 * Con `cache` por lo mismo que `obtenerCuponPublico`. El instante se toma acá
 * adentro y no llega como argumento para que las dos llamadas del render
 * compartan la consulta: un `Date` distinto en cada una serían dos claves.
 */
export const obtenerComercioPublico = cache(
  async (slug: string): Promise<ComercioConCupones | null> => {
    if (!esSlug(slug)) return null;

    return prisma.comercio.findFirst({
      where: { slug, estado: "APROBADO" },
      select: {
        ...COMERCIO_EN_FICHA,
        cupones: {
          // En el sitio, sólo los de regalo: los que cuestan Tucus se ven en
          // la billetera de los clientes del local.
          where: { ...filtroALaVista(new Date()), tucusPorCanje: null },
          select: CUPON_PUBLICO,
          orderBy: [{ creadoEn: "desc" }, { id: "asc" }],
          take: MAXIMO_DE_CUPONES_POR_LOCAL,
        },
      },
    });
  },
);

// --------------------------------------------------------------------------
// Datos de ejemplo
// --------------------------------------------------------------------------

/**
 * ¿Alguno de los locales que se están mostrando es de ejemplo?
 *
 * Decide si la página lleva el aviso. Mira lo que hay en pantalla y no la base
 * entera: el aviso dice «los locales que ves», y si los de ejemplo quedaron
 * afuera por un filtro no hay nada que aclarar.
 */
export function hayDatosDeEjemplo(
  comercios: ReadonlyArray<{ esEjemplo: boolean }>,
): boolean {
  return comercios.some((comercio) => comercio.esEjemplo);
}

/**
 * Los cupones con precio en Tucus de un local, a la vista, si esa cuenta ya es
 * cliente del local (tiene Tucus de ahí). Para la billetera: en el sitio no
 * aparecen.
 */
export async function cuponesConTucusDelLocal(
  comercioId: string,
  usuarioId: string,
  ahora: Date = new Date(),
): Promise<CuponPublico[]> {
  return prisma.cupon.findMany({
    where: {
      ...filtroALaVista(ahora),
      comercioId,
      tucusPorCanje: { not: null },
      comercio: { estado: "APROBADO", saldosDeTucus: { some: { usuarioId } } },
    },
    select: CUPON_PUBLICO,
    orderBy: [{ tucusPorCanje: "asc" }, { id: "asc" }],
    take: MAXIMO_DE_CUPONES_POR_LOCAL,
  });
}
