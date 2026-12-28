import { after } from "next/server";
import { filtroALaVista } from "@/lib/consultas-publicas";
import { prisma } from "@/lib/db";
import { RUBROS, ubicacionDeLocal } from "@/lib/etiquetas";
import { fechaLarga } from "@/lib/fechas";
import { configMigue } from "./config";
import { MAXIMO_CUPONES, MAXIMO_LOCALES, type DatosPublicosMigue } from "./datos-publicos";
import type { DependenciasMigueInterno } from "./interno";
import { log, resumenError } from "./log";
import type { ConexionModelo } from "./openrouter";
import type { DependenciasMiguePublico } from "./publico";
import { registrarConsulta, type CanalMigue, type DatosConsulta } from "./registro";
import { armarReporte, enviarReporte } from "./reporte";
import type { DependenciasTope } from "./tope";

/**
 * Migue con lo de la app puesto: el entorno, la base y los datos públicos. Es
 * lo único que importan las rutas (/api/migue y /api/migue/interno). Nada se
 * resuelve al importar: `next build` importa esto sin entorno ni base.
 */

export function conexionModelo(): ConexionModelo {
  const c = configMigue();
  return { clave: c.clave, modelo: c.modelo, url: c.url, referer: c.referer };
}

/** Sin secreto no hay HMAC, y sin HMAC no hay tope: entonces tampoco hay modelo (contesta el buscador). */
function dependenciasTope(): DependenciasTope | null {
  const c = configMigue();
  if (!c.secreto) return null;
  return { base: prisma, secreto: c.secreto, topes: { persona: c.topePersona, global: c.topeGlobal } };
}

/**
 * El tope de las otras tareas que usan el modelo (escribir una descripción,
 * revisar un cambio): propio por persona, para que no le gasten las preguntas
 * del chat, y el mismo global por hora, que es el techo de gasto de todo. Sin
 * secreto, `null`: no se llama al modelo.
 */
export function topeDeTarea(porPersona: number): DependenciasTope | null {
  const tope = dependenciasTope();
  return tope && { ...tope, topes: { ...tope.topes, persona: porPersona } };
}

/** ¿Hay con qué llamar al modelo? Para no ofrecer un botón que no va a andar. */
export function hayModelo(): boolean {
  return Boolean(conexionModelo().clave && dependenciasTope());
}

/**
 * Los locales y los beneficios que ya muestra el sitio. Si la base no
 * responde, Migue contesta igual sin ellos (y dice que no tiene el dato).
 */
async function datosPublicos(): Promise<DatosPublicosMigue> {
  const ahora = new Date();
  try {
    const [comercios, cupones] = await Promise.all([
      prisma.comercio.findMany({
        where: { estado: "APROBADO" },
        select: { nombre: true, slug: true, rubro: true, planta: true, numeroLocal: true, horarios: true, esEjemplo: true },
        orderBy: { nombre: "asc" },
        take: MAXIMO_LOCALES,
      }),
      prisma.cupon.findMany({
        // Los de regalo: los que se pagan con Tucus no se muestran en el sitio.
        where: { ...filtroALaVista(ahora), tucusPorCanje: null, comercio: { estado: "APROBADO" } },
        select: {
          titulo: true,
          sello: true,
          vigenteHasta: true,
          diasYHorarios: true,
          comercio: { select: { nombre: true, slug: true, esEjemplo: true } },
        },
        orderBy: { vigenteHasta: "asc" },
        take: MAXIMO_CUPONES,
      }),
    ]);
    return {
      locales: comercios.map((c) => ({
        nombre: c.nombre,
        slug: c.slug,
        rubro: RUBROS[c.rubro],
        ubicacion: ubicacionDeLocal(c.planta, c.numeroLocal),
        horarios: c.horarios,
        esEjemplo: c.esEjemplo,
      })),
      cupones: cupones.map((c) => ({
        titulo: c.titulo,
        sello: c.sello,
        local: c.comercio.nombre,
        slugLocal: c.comercio.slug,
        vence: fechaLarga(c.vigenteHasta, ahora),
        diasYHorarios: c.diasYHorarios,
        esEjemplo: c.comercio.esEjemplo,
      })),
    };
  } catch (error) {
    log.error("migue.sitio_sin_datos", resumenError(error));
    return { locales: [], cupones: [] };
  }
}

export function dependenciasPublico(): DependenciasMiguePublico {
  return { conexion: conexionModelo(), tope: dependenciasTope(), datos: datosPublicos };
}

export function dependenciasInterno(): DependenciasMigueInterno {
  return { conexion: conexionModelo(), tope: dependenciasTope() };
}

/** El registro (consultas_migue). Nunca tira. */
export function registrar(datos: DatosConsulta): Promise<void> {
  return registrarConsulta(prisma, datos);
}

/** Después de contestar: no demora la respuesta. `after()` fuera de un pedido tira, y entonces va suelto. */
function despues(tarea: () => Promise<void>): void {
  try {
    after(tarea);
  } catch {
    void tarea();
  }
}

/** El reporte al tablero de Migues de la Dirección de IA. Sin MIGUE_API_KEY y MIGUE_DASHBOARD_URL, nada. */
export function reportarAlTablero(canal: CanalMigue, resuelta: boolean, empezo: Date): void {
  const tablero = configMigue().tablero;
  if (!tablero) return;
  const reporte = armarReporte({ canal, resuelta, empezo });
  despues(() => enviarReporte(reporte, tablero));
}

let ultimaPurga = 0;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

/**
 * La retención (90 días las consultas, un día los contadores), una vez por
 * día y por proceso, después de contestar. En la VPS corre un solo proceso.
 */
export function purgarSiToca(ahora = Date.now()): void {
  if (ahora - ultimaPurga < UN_DIA_MS) return;
  ultimaPurga = ahora;
  despues(async () => {
    try {
      await prisma.$executeRaw`SELECT f_purgar_migue()`;
    } catch (error) {
      log.warn("migue.purga_fallo", resumenError(error));
    }
  });
}
