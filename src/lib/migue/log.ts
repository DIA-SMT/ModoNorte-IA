/**
 * El log de Migue: **estados, nunca texto**. Ni la pregunta ni la respuesta ni
 * quién preguntó: solo qué pasó («migue.modelo_rechazo», «migue.tope_sin_base»)
 * y, a lo sumo, un código o el nombre del error. Va a la salida de pm2, como
 * el resto de los registros del sitio.
 */

type Detalle = Record<string, string | number | boolean | null | undefined>;

function escribir(nivel: "warn" | "error", evento: string, detalle?: Detalle) {
  const linea = JSON.stringify({ evento, ...detalle });
  if (nivel === "error") console.error(`[migue] ${linea}`);
  else console.warn(`[migue] ${linea}`);
}

export const log = {
  warn: (evento: string, detalle?: Detalle) => escribir("warn", evento, detalle),
  error: (evento: string, detalle?: Detalle) => escribir("error", evento, detalle),
};

/** Del error, solo el nombre y un código si lo tiene: el mensaje puede traer datos. */
export function resumenError(error: unknown): Detalle {
  if (error instanceof Error) {
    const codigo = (error as { code?: unknown }).code;
    return { error: error.name, ...(typeof codigo === "string" ? { codigo: codigo.slice(0, 40) } : {}) };
  }
  return { error: typeof error };
}
