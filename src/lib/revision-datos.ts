import { randomUUID } from "node:crypto";

import type { Prisma, SeccionDeFicha } from "@prisma/client";

import {
  puedeDecidirSobre,
  type QuienMira,
} from "@/lib/admin-reglas";
import { prisma } from "@/lib/db";
import { esUuid } from "@/lib/filtros-publicos";
import {
  conCambios,
  hastaCuandoPorPersona,
  leerDatosDeCambio,
  mismosDatos,
  SECCIONES,
  separarCambios,
  seRevisanLosCambios,
  sigueVigente,
  vaPorPersona,
  valoresActuales,
  type DatosDeCambio,
  type FichaPublica,
} from "@/lib/revision-reglas";
import { almacenamiento } from "@/lib/storage";

/**
 * Los cambios de ficha, contra la base.
 *
 * Mantiene las dos reglas de `src/lib/admin-datos.ts`: lo que autoriza una
 * escritura va en su `where`, y el renglón de `RegistroDeAdmin` va en la misma
 * transacción. Y suma una:
 *
 *  · **Se decide sobre una versión** (`enviadoEn`). Mientras alguien mira un
 *    cambio, el comerciante puede mandar otro encima: sin eso, una persona
 *    aprobaría una foto que nunca vio.
 *
 * Todas las que cambian lo publicado empiezan bloqueando la fila del comercio
 * (`fichaBloqueada`): guardar, publicar y bajar a la vez se hacen de a uno.
 *
 * Sólo servidor.
 */

/** Lo que se necesita de un comercio para comparar y publicar. */
const FICHA_PUBLICA = {
  nombre: true,
  rubro: true,
  planta: true,
  numeroLocal: true,
  descripcion: true,
  horarios: true,
  whatsapp: true,
  telefono: true,
  instagram: true,
  sitioWeb: true,
  logo: true,
  imagenPortada: true,
} satisfies Prisma.ComercioSelect;

const COMERCIO_A_REVISAR = {
  ...FICHA_PUBLICA,
  id: true,
  slug: true,
  estado: true,
  esEjemplo: true,
  revisionPorPersonaHasta: true,
} satisfies Prisma.ComercioSelect;

async function fichaBloqueada(tx: Prisma.TransactionClient, comercioId: string) {
  await tx.$queryRaw`SELECT id FROM comercios WHERE id = ${comercioId}::uuid FOR UPDATE`;
  return tx.comercio.findUnique({
    where: { id: comercioId },
    select: COMERCIO_A_REVISAR,
  });
}

// ---------------------------------------------------------------------------
// El comerciante guarda
// ---------------------------------------------------------------------------

export type ComoSeGuardo =
  /** El local no está publicado: se guardó todo y no hay nada que revisar. */
  | { como: "directo" }
  /** Está publicado: `enRevision` son los cambios que quedaron esperando. */
  | {
      como: "revision";
      enRevision: Array<{ id: string; seccion: SeccionDeFicha }>;
      /** Los que se mandaron recién (los otros ya estaban esperando). */
      nuevos: string[];
      seQuitoAlgo: boolean;
    };

/**
 * Guarda lo que mandó el comerciante: directo si su local no está publicado,
 * o como cambios a revisar si lo está.
 *
 * `propuesta` arma la ficha entera a partir de lo que hoy se ve en el
 * formulario (lo publicado con los cambios que esperan encima): hace falta para
 * las imágenes, que si no vino un archivo nuevo quedan como estaban.
 */
export async function guardarFicha({
  comercioId,
  propuesta,
  privados,
  ahora,
}: {
  comercioId: string;
  propuesta: (enPantalla: FichaPublica) => FichaPublica;
  /** Lo que no se publica nunca: se guarda siempre directo. */
  privados: { responsable: string; cuit: string | null };
  ahora: Date;
}): Promise<ComoSeGuardo | null> {
  const viejas: Array<string | null> = [];

  const resultado = await prisma.$transaction(
    async (tx): Promise<ComoSeGuardo | null> => {
      const comercio = await fichaBloqueada(tx, comercioId);
      if (!comercio) return null;

      const esperando = await tx.cambioDeFicha.findMany({
        where: { comercioId, estado: "PENDIENTE" },
        select: { id: true, seccion: true, datos: true },
      });

      const publicado = soloPublica(comercio);
      const enPantalla = conCambios(publicado, esperando);
      const nueva = propuesta(enPantalla);
      viejas.push(
        publicado.logo,
        publicado.imagenPortada,
        enPantalla.logo,
        enPantalla.imagenPortada,
      );

      if (!seRevisanLosCambios(comercio.estado)) {
        await tx.comercio.update({
          where: { id: comercioId },
          data: { ...nueva, ...privados },
          select: { id: true },
        });
        // Lo que esperaba ya quedó adentro de la ficha.
        await tx.cambioDeFicha.deleteMany({
          where: { comercioId, estado: "PENDIENTE" },
        });
        return { como: "directo" };
      }

      const { directo, aRevisar } = separarCambios(publicado, nueva);
      await tx.comercio.update({
        where: { id: comercioId },
        data: { ...directo, ...privados },
        select: { id: true },
      });

      const enRevision: Array<{ id: string; seccion: SeccionDeFicha }> = [];
      const nuevos: string[] = [];

      for (const seccion of SECCIONES) {
        const datos = aRevisar[seccion];
        const anterior = esperando.find((c) => c.seccion === seccion);

        if (!datos) {
          // Quedó como lo publicado: si algo esperaba, se arrepintió.
          if (anterior) {
            await tx.cambioDeFicha.delete({ where: { id: anterior.id } });
          }
          continue;
        }

        const yaEsperaba =
          anterior && leerDatosDeCambio(seccion, anterior.datos);
        if (anterior && yaEsperaba && mismosDatos(yaEsperaba, datos)) {
          enRevision.push({ id: anterior.id, seccion });
          continue;
        }

        const id = anterior?.id ?? randomUUID();
        const contenido = {
          datos: datos as Prisma.InputJsonObject,
          enviadoEn: ahora,
          veredictoMigue: null,
          motivoMigue: null,
        };
        if (anterior) {
          await tx.cambioDeFicha.update({ where: { id }, data: contenido });
        } else {
          await tx.cambioDeFicha.create({
            data: { id, comercioId, seccion, ...contenido },
          });
        }
        enRevision.push({ id, seccion });
        nuevos.push(id);
      }

      return {
        como: "revision",
        enRevision,
        nuevos,
        seQuitoAlgo: Object.keys(directo).length > 0,
      };
    },
  );

  if (resultado) await limpiarImagenes(comercioId, viejas);
  return resultado;
}

/** Sólo los campos públicos, sin el resto de la fila. */
function soloPublica(comercio: FichaPublica): FichaPublica {
  return Object.fromEntries(
    Object.keys(FICHA_PUBLICA).map((campo) => [
      campo,
      comercio[campo as keyof FichaPublica],
    ]),
  ) as unknown as FichaPublica;
}

/** Los cambios que esperan revisión, para dibujar la ficha del comerciante. */
export async function cambiosEsperando(comercioId: string) {
  return prisma.cambioDeFicha.findMany({
    where: { comercioId, estado: "PENDIENTE" },
    select: { id: true, seccion: true, datos: true, enviadoEn: true },
    orderBy: { enviadoEn: "asc" },
  });
}

export interface CambioNoPublicado {
  id: string;
  seccion: SeccionDeFicha;
  estado: "RECHAZADO" | "BAJADO";
  motivo: string;
  revisadoEn: Date | null;
}

const DIAS_DE_AVISO = 30;

/**
 * Lo que no se le publicó y todavía no volvió a mandar, con el motivo.
 *
 * De cada sección cuenta sólo el último cambio: si después mandó otro, el
 * aviso viejo ya no dice nada.
 */
export async function cambiosNoPublicados(
  comercioId: string,
  ahora: Date,
): Promise<CambioNoPublicado[]> {
  const ultimos = await prisma.cambioDeFicha.findMany({
    where: { comercioId },
    distinct: ["seccion"],
    orderBy: [{ seccion: "asc" }, { enviadoEn: "desc" }],
    select: {
      id: true,
      seccion: true,
      estado: true,
      motivo: true,
      revisadoEn: true,
    },
  });
  const desde = new Date(ahora.getTime() - DIAS_DE_AVISO * 24 * 60 * 60 * 1000);

  return ultimos.flatMap((cambio) =>
    (cambio.estado === "RECHAZADO" || cambio.estado === "BAJADO") &&
    cambio.revisadoEn &&
    cambio.revisadoEn >= desde
      ? [{ ...cambio, estado: cambio.estado, motivo: cambio.motivo ?? "" }]
      : [],
  );
}

// ---------------------------------------------------------------------------
// Decidir
// ---------------------------------------------------------------------------

export type ResultadoDeRevision =
  | { ok: true; comercio: { id: string; slug: string; nombre: string } }
  | { ok: false; motivo: "no-encontrado" | "cambio" }
  | { ok: false; motivo: "no-permitido"; texto: string };

interface QuienDecide {
  adminId: string;
  adminEsDemo: boolean;
}

const NO_ESTA: ResultadoDeRevision = { ok: false, motivo: "no-encontrado" };
const CAMBIO: ResultadoDeRevision = { ok: false, motivo: "cambio" };

/** Un cambio con su comercio bloqueado, o por qué no se puede tocar. */
async function abrirCambio(
  tx: Prisma.TransactionClient,
  cambioId: string,
  admin: QuienMira | null,
) {
  if (!esUuid(cambioId)) return { ok: false as const, resultado: NO_ESTA };
  const id = cambioId.toLowerCase();

  const donde = await tx.cambioDeFicha.findUnique({
    where: { id },
    select: { comercioId: true },
  });
  if (!donde) return { ok: false as const, resultado: NO_ESTA };

  // Con la fila del comercio bloqueada, el cambio se lee **después**: lo que
  // se lee acá ya no lo puede mover nadie hasta que termine esto.
  const comercio = await fichaBloqueada(tx, donde.comercioId);
  const cambio = await tx.cambioDeFicha.findUnique({ where: { id } });
  if (!comercio || !cambio) return { ok: false as const, resultado: NO_ESTA };

  if (admin) {
    const alcance = puedeDecidirSobre(admin, comercio);
    if (!alcance.ok) {
      return {
        ok: false as const,
        resultado: {
          ok: false,
          motivo: "no-permitido",
          texto: alcance.motivo,
        } as ResultadoDeRevision,
      };
    }
  }

  return { ok: true as const, comercio, cambio };
}

function listo(comercio: {
  id: string;
  slug: string;
  nombre: string;
}): ResultadoDeRevision {
  return {
    ok: true,
    comercio: { id: comercio.id, slug: comercio.slug, nombre: comercio.nombre },
  };
}

/**
 * Publica un cambio: lo aprueba una persona, o Migue.
 *
 * De Migue no hay renglón en `RegistroDeAdmin` —no es un administrador—: queda
 * en el propio cambio (`porMigue`), que es lo que lista «Publicados por Migue».
 */
export async function publicarCambio({
  cambioId,
  version,
  quien,
  ahora,
}: {
  cambioId: string;
  /** El `enviadoEn` de lo que se miró. */
  version: Date;
  quien: QuienDecide | { migue: true; motivo: string };
  ahora: Date;
}): Promise<ResultadoDeRevision> {
  const persona = "adminId" in quien ? quien : null;
  const viejas: Array<string | null> = [];

  const resultado = await prisma.$transaction(async (tx) => {
    const abierto = await abrirCambio(
      tx,
      cambioId,
      persona && { esDemo: persona.adminEsDemo },
    );
    if (!abierto.ok) return abierto.resultado;
    const { comercio, cambio } = abierto;

    const datos = leerDatosDeCambio(cambio.seccion, cambio.datos);
    if (
      cambio.estado !== "PENDIENTE" ||
      cambio.enviadoEn.getTime() !== version.getTime() ||
      !seRevisanLosCambios(comercio.estado) ||
      !datos ||
      // Entre que Migue miró y ahora, una persona pudo bajarle algo.
      (!persona && vaPorPersona(comercio.revisionPorPersonaHasta, ahora))
    ) {
      return CAMBIO;
    }

    viejas.push(comercio.logo, comercio.imagenPortada);

    await tx.cambioDeFicha.update({
      where: { id: cambio.id },
      data: {
        estado: "APROBADO",
        motivo: null,
        anterior: valoresActuales(comercio, datos) as Prisma.InputJsonObject,
        revisadoEn: ahora,
        revisadoPorId: persona?.adminId ?? null,
        porMigue: persona === null,
        ...("migue" in quien
          ? { veredictoMigue: "BIEN" as const, motivoMigue: quien.motivo }
          : {}),
      },
    });
    await tx.comercio.update({
      where: { id: comercio.id },
      data: datos,
      select: { id: true },
    });
    if (persona) {
      await tx.registroDeAdmin.create({
        data: {
          id: randomUUID(),
          adminId: persona.adminId,
          accion: "APROBAR_CAMBIO",
          comercioId: comercio.id,
          creadoEn: ahora,
        },
      });
    }
    return listo(comercio);
  });

  if (resultado.ok) await limpiarImagenes(resultado.comercio.id, viejas);
  return resultado;
}

/** No se publica. El motivo lo lee el comerciante. */
export async function rechazarCambio({
  cambioId,
  version,
  motivo,
  quien,
  ahora,
}: {
  cambioId: string;
  version: Date;
  motivo: string;
  quien: QuienDecide;
  ahora: Date;
}): Promise<ResultadoDeRevision> {
  const resultado = await prisma.$transaction(async (tx) => {
    const abierto = await abrirCambio(tx, cambioId, {
      esDemo: quien.adminEsDemo,
    });
    if (!abierto.ok) return abierto.resultado;
    const { comercio, cambio } = abierto;

    if (
      cambio.estado !== "PENDIENTE" ||
      cambio.enviadoEn.getTime() !== version.getTime()
    ) {
      return CAMBIO;
    }

    await tx.cambioDeFicha.update({
      where: { id: cambio.id },
      data: {
        estado: "RECHAZADO",
        motivo,
        revisadoEn: ahora,
        revisadoPorId: quien.adminId,
      },
    });
    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId: quien.adminId,
        accion: "RECHAZAR_CAMBIO",
        comercioId: comercio.id,
        motivo,
        creadoEn: ahora,
      },
    });
    return listo(comercio);
  });

  if (resultado.ok) await limpiarImagenes(resultado.comercio.id);
  return resultado;
}

/**
 * Baja algo que había publicado Migue: vuelve lo de antes, y por
 * `DIAS_POR_PERSONA` a ese local lo revisa sólo una persona.
 *
 * Sólo si lo publicado sigue siendo lo que trajo ese cambio. Si después se
 * publicó otra cosa, volver atrás pisaría algo que ya se revisó.
 */
export async function bajarCambio({
  cambioId,
  motivo,
  quien,
  ahora,
}: {
  cambioId: string;
  motivo: string;
  quien: QuienDecide;
  ahora: Date;
}): Promise<ResultadoDeRevision> {
  const viejas: Array<string | null> = [];

  const resultado = await prisma.$transaction(async (tx) => {
    const abierto = await abrirCambio(tx, cambioId, {
      esDemo: quien.adminEsDemo,
    });
    if (!abierto.ok) return abierto.resultado;
    const { comercio, cambio } = abierto;

    const datos = leerDatosDeCambio(cambio.seccion, cambio.datos);
    const anterior = leerDatosDeCambio(cambio.seccion, cambio.anterior);
    if (
      cambio.estado !== "APROBADO" ||
      !cambio.porMigue ||
      !datos ||
      !anterior ||
      !sigueVigente(comercio, datos)
    ) {
      return CAMBIO;
    }

    viejas.push(comercio.logo, comercio.imagenPortada);

    await tx.cambioDeFicha.update({
      where: { id: cambio.id },
      data: {
        estado: "BAJADO",
        motivo,
        revisadoEn: ahora,
        revisadoPorId: quien.adminId,
      },
    });
    await tx.comercio.update({
      where: { id: comercio.id },
      data: { ...anterior, revisionPorPersonaHasta: hastaCuandoPorPersona(ahora) },
      select: { id: true },
    });
    await tx.registroDeAdmin.create({
      data: {
        id: randomUUID(),
        adminId: quien.adminId,
        accion: "BAJAR_CAMBIO",
        comercioId: comercio.id,
        motivo,
        creadoEn: ahora,
      },
    });
    return listo(comercio);
  });

  if (resultado.ok) await limpiarImagenes(resultado.comercio.id, viejas);
  return resultado;
}

// ---------------------------------------------------------------------------
// La bandeja
// ---------------------------------------------------------------------------

/** Lo que le toca mirar a quien administra: el de demostración, sólo ejemplos. */
function esperandoRevision(quienMira: QuienMira): Prisma.CambioDeFichaWhereInput {
  return {
    estado: "PENDIENTE",
    comercio: {
      estado: "APROBADO",
      ...(quienMira.esDemo ? { esEjemplo: true } : {}),
    },
  };
}

export async function contarCambiosEsperando(
  quienMira: QuienMira,
): Promise<number> {
  return prisma.cambioDeFicha.count({ where: esperandoRevision(quienMira) });
}

const CAMBIO_EN_BANDEJA = {
  id: true,
  seccion: true,
  datos: true,
  anterior: true,
  enviadoEn: true,
  revisadoEn: true,
  veredictoMigue: true,
  motivoMigue: true,
  comercio: { select: COMERCIO_A_REVISAR },
} satisfies Prisma.CambioDeFichaSelect;

export interface CambioEnBandeja {
  id: string;
  seccion: SeccionDeFicha;
  enviadoEn: Date;
  revisadoEn: Date | null;
  /** Lo que propone, y cómo estaba o está publicado eso mismo. */
  nuevo: DatosDeCambio;
  antes: DatosDeCambio;
  opinionDeMigue: { bien: boolean; motivo: string } | null;
  /** Lo publicado sigue siendo lo de este cambio. Sólo tiene sentido en los de Migue. */
  vigente: boolean;
  comercio: {
    id: string;
    slug: string;
    nombre: string;
    esEjemplo: boolean;
    porPersonaHasta: Date | null;
  };
}

type FilaDeBandeja = Prisma.CambioDeFichaGetPayload<{
  select: typeof CAMBIO_EN_BANDEJA;
}>;

function enBandeja(fila: FilaDeBandeja): CambioEnBandeja[] {
  const nuevo = leerDatosDeCambio(fila.seccion, fila.datos);
  if (!nuevo) return [];
  return [
    {
      id: fila.id,
      seccion: fila.seccion,
      enviadoEn: fila.enviadoEn,
      revisadoEn: fila.revisadoEn,
      nuevo,
      antes:
        leerDatosDeCambio(fila.seccion, fila.anterior) ??
        valoresActuales(fila.comercio, nuevo),
      opinionDeMigue: fila.veredictoMigue && {
        bien: fila.veredictoMigue === "BIEN",
        motivo: fila.motivoMigue ?? "",
      },
      vigente: sigueVigente(fila.comercio, nuevo),
      comercio: {
        id: fila.comercio.id,
        slug: fila.comercio.slug,
        nombre: fila.comercio.nombre,
        esEjemplo: fila.comercio.esEjemplo,
        porPersonaHasta: fila.comercio.revisionPorPersonaHasta,
      },
    },
  ];
}

const CAMBIOS_POR_PANTALLA = 50;

/** Los cambios que esperan a una persona, lo más viejo primero. */
export async function listarCambiosEsperando(
  quienMira: QuienMira,
): Promise<CambioEnBandeja[]> {
  const filas = await prisma.cambioDeFicha.findMany({
    where: esperandoRevision(quienMira),
    select: CAMBIO_EN_BANDEJA,
    orderBy: [{ enviadoEn: "asc" }, { id: "asc" }],
    take: CAMBIOS_POR_PANTALLA,
  });
  return filas.flatMap(enBandeja);
}

/** Lo que publicó Migue solo, lo último primero. */
export async function listarPublicadosPorMigue(
  quienMira: QuienMira,
): Promise<CambioEnBandeja[]> {
  const filas = await prisma.cambioDeFicha.findMany({
    where: {
      estado: "APROBADO",
      porMigue: true,
      ...(quienMira.esDemo ? { comercio: { esEjemplo: true } } : {}),
    },
    select: CAMBIO_EN_BANDEJA,
    orderBy: [{ revisadoEn: "desc" }, { id: "asc" }],
    take: CAMBIOS_POR_PANTALLA,
  });
  return filas.flatMap(enBandeja);
}

// ---------------------------------------------------------------------------
// Imágenes
// ---------------------------------------------------------------------------

/**
 * Borra del disco las imágenes de un local que ya no usa nada.
 *
 * Con la revisión, una foto puede estar en cuatro lados: publicada, esperando,
 * o guardada como «lo de antes» de algo que publicó Migue (hace falta para
 * poder volver). En vez de decidir en cada operación qué sobra, se juntan las
 * que aparecen en los cambios de ese local y se borran las que no estén en
 * ninguno de esos lugares.
 *
 * Es limpieza y corre después de guardar: si falla, sobra un archivo y nada
 * más. Sólo toca la carpeta de ese local, así nunca borra las fotos de ejemplo
 * del sitio.
 */
export async function limpiarImagenes(
  comercioId: string,
  otras: ReadonlyArray<string | null> = [],
): Promise<void> {
  try {
    const [comercio, cambios] = await Promise.all([
      prisma.comercio.findUnique({
        where: { id: comercioId },
        select: FICHA_PUBLICA,
      }),
      prisma.cambioDeFicha.findMany({
        where: { comercioId, seccion: { in: ["LOGO", "PORTADA"] } },
        select: {
          seccion: true,
          estado: true,
          porMigue: true,
          datos: true,
          anterior: true,
        },
        orderBy: { enviadoEn: "desc" },
        take: 20,
      }),
    ]);
    if (!comercio) return;

    const enUso = new Set<string | null | undefined>([
      comercio.logo,
      comercio.imagenPortada,
    ]);
    const vistas = new Set<string | null | undefined>(otras);

    for (const cambio of cambios) {
      const datos = leerDatosDeCambio(cambio.seccion, cambio.datos);
      const antes = leerDatosDeCambio(cambio.seccion, cambio.anterior);
      for (const ruta of [datos?.logo, datos?.imagenPortada]) {
        vistas.add(ruta);
        if (cambio.estado === "PENDIENTE") enUso.add(ruta);
      }
      const sePuedeBajar =
        cambio.estado === "APROBADO" &&
        cambio.porMigue &&
        datos !== null &&
        sigueVigente(comercio, datos);
      for (const ruta of [antes?.logo, antes?.imagenPortada]) {
        vistas.add(ruta);
        if (sePuedeBajar) enUso.add(ruta);
      }
    }

    const propias = `comercios/${comercioId}/`;
    for (const ruta of vistas) {
      if (ruta?.startsWith(propias) && !enUso.has(ruta)) {
        await almacenamiento.eliminar(ruta);
      }
    }
  } catch (error) {
    console.error(
      "[revision] no se pudieron limpiar las imágenes:",
      error instanceof Error ? error.name : "error desconocido",
    );
  }
}
