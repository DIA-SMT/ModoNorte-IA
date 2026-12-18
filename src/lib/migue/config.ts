import { z } from "zod";

/**
 * La configuración de Migue, desde el entorno (estándar DIA, 05-migue §11).
 * Se lee recién al usarla, nunca al importar: `next build` compila sin
 * variables.
 *
 * - Sin OPENROUTER_API_KEY Migue no se apaga: contesta con las respuestas
 *   escritas de cada pantalla y el buscador por palabras.
 * - MIGUE_API_KEY y MIGUE_DASHBOARD_URL (el tablero de Migues de la Dirección
 *   de IA) van las dos juntas o ninguna: con una sola, el reporte queda
 *   apagado y se avisa en el log.
 * - La sal del tope es SESION_SECRETO, la misma de las sesiones: no hace falta
 *   otra variable.
 */

const numeroPositivo = (porDefecto: number) =>
  z.preprocess((v) => (v === undefined || v === "" ? porDefecto : Number(v)), z.number().int().positive().max(100_000));

/** Una variable vacía (`VAR=""`, como en .env.example) es una variable sin poner. */
const texto = <T extends z.ZodTypeAny>(esquema: T) => z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), esquema);

const ESQUEMA = z.object({
  OPENROUTER_API_KEY: texto(z.string().trim().optional()),
  OPENROUTER_MODEL: texto(
    z
      .string()
      .trim()
      .regex(/^[a-z0-9._-]+\/[a-z0-9.:_-]+$/i, "OPENROUTER_MODEL va como <proveedor>/<modelo>")
      .optional(),
  ),
  OPENROUTER_URL: texto(z.string().trim().url().optional()),
  NEXT_PUBLIC_APP_URL: texto(z.string().trim().optional()),
  MIGUE_TOPE_PERSONA: numeroPositivo(20),
  MIGUE_TOPE_GLOBAL: numeroPositivo(300),
  MIGUE_API_KEY: texto(z.string().trim().optional()),
  MIGUE_DASHBOARD_URL: texto(z.string().trim().optional()),
  SESION_SECRETO: texto(z.string().optional()),
});

export const MODELO_POR_DEFECTO = "openai/gpt-4o-mini";
export const URL_OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";

export interface ConfigMigue {
  clave: string | null;
  modelo: string;
  url: string;
  referer: string | null;
  topePersona: number;
  topeGlobal: number;
  secreto: string | null;
  tablero: { clave: string; url: string } | null;
}

function origen(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

let avisoDelTablero = false;

/** Pura salvo por el aviso del tablero: recibe el entorno. */
export function configMigue(env: Record<string, string | undefined> = process.env): ConfigMigue {
  // Una variable mal escrita no tumba a Migue ni se lleva a las demás: se
  // descarta esa sola (vuelve a su valor por defecto) y se avisa en el log.
  const r = ESQUEMA.safeParse(env);
  let e: z.infer<typeof ESQUEMA>;
  if (r.success) {
    e = r.data;
  } else {
    const malas = [...new Set(r.error.issues.map((i) => String(i.path[0])))];
    console.warn(`[migue] ${JSON.stringify({ evento: "migue.entorno_invalido", campos: malas.join(",") })}`);
    const limpio = { ...env };
    for (const campo of malas) delete limpio[campo];
    e = ESQUEMA.parse(limpio);
  }

  const claveTablero = e.MIGUE_API_KEY || null;
  const urlTablero = origen(e.MIGUE_DASHBOARD_URL) ? e.MIGUE_DASHBOARD_URL!.replace(/\/+$/, "") : null;
  if (Boolean(claveTablero) !== Boolean(urlTablero) && !avisoDelTablero) {
    avisoDelTablero = true;
    console.warn(`[migue] ${JSON.stringify({ evento: "migue.tablero_a_medias" })}`);
  }

  return {
    clave: e.OPENROUTER_API_KEY || null,
    modelo: e.OPENROUTER_MODEL || MODELO_POR_DEFECTO,
    url: e.OPENROUTER_URL || URL_OPENROUTER,
    referer: origen(e.NEXT_PUBLIC_APP_URL),
    topePersona: e.MIGUE_TOPE_PERSONA,
    topeGlobal: e.MIGUE_TOPE_GLOBAL,
    secreto: e.SESION_SECRETO && e.SESION_SECRETO.length >= 32 ? e.SESION_SECRETO : null,
    tablero: claveTablero && urlTablero ? { clave: claveTablero, url: urlTablero } : null,
  };
}
