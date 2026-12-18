/**
 * Lo que contesta Migue sin modelo (estándar DIA, 05-migue §1: «nunca rompe
 * por el modelo»): sin clave, si el modelo falla o tarda, o si se pasó el
 * tope. Contesta peor, pero contesta, y no gasta nada.
 *
 * Dos piezas:
 *
 * - **Atajos** de charla (saludo, gracias), solo en el primer mensaje: un
 *   falso positivo más adelante le cambiaría la respuesta a alguien que
 *   estaba preguntando otra cosa.
 * - **Buscador por palabras** sobre las mismas fichas que ve el modelo: la
 *   que más palabras comparte con la pregunta, si comparte alguna que importe.
 *
 * Pura.
 */

export interface Ficha {
  titulo: string;
  texto: string;
  /** El botón que va con la respuesta. */
  enlace?: { href: string; etiqueta: string };
}

export interface RespuestaSinModelo {
  texto: string;
  enlaces: Array<{ href: string; etiqueta: string }>;
  resuelta: boolean;
}

/** Sin tildes, en minúscula y sin signos: «Cómo junto Tucus?» → «como junto tucus». */
export function simplificar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const VACIAS = new Set(
  "a al algo como con cual cuando de del donde el ella en es esa ese esta este hay la las le lo los me mi mis no o para por que se si sin su sus te tengo tu tus un una uno y ya yo hola buenas puedo hago hacer quiero saber necesito".split(" "),
);

/** Las palabras que importan, con el plural reducido («cupones» → «cupon»). */
export function palabras(texto: string): string[] {
  return simplificar(texto)
    .split(" ")
    .filter((p) => p.length > 2 && !VACIAS.has(p))
    .map((p) => p.replace(/(es|s)$/, ""));
}

const SALUDO = /^(hola+|buen[ao]s?( dias| tardes| noches)?|que tal|hey|holis|saludos)$/;
const GRACIAS = /^(muchas )?(gracias|grax|genial|perfecto|listo|ok|oka|dale|joya|barbaro)( migue)?$/;

/** Un atajo de charla, solo si es el primer mensaje y no trae nada más. */
export function atajoDeCharla(pregunta: string, esPrimera: boolean, presentacion: string): RespuestaSinModelo | null {
  if (!esPrimera) return null;
  const p = simplificar(pregunta).replace(/\s*migue$/, "");
  if (SALUDO.test(p)) return { texto: presentacion, enlaces: [], resuelta: true };
  if (GRACIAS.test(p)) return { texto: "¡De nada! Si te surge otra duda, acá estoy.", enlaces: [], resuelta: true };
  return null;
}

/** La ficha que más palabras comparte con la pregunta (`null` si ninguna comparte nada). */
export function buscar(pregunta: string, fichas: readonly Ficha[]): Ficha | null {
  const buscadas = new Set(palabras(pregunta));
  if (buscadas.size === 0) return null;
  let mejor: { ficha: Ficha; puntos: number } | null = null;
  for (const ficha of fichas) {
    const enTitulo = new Set(palabras(ficha.titulo));
    const enTexto = new Set(palabras(ficha.texto));
    let puntos = 0;
    for (const p of buscadas) {
      if (enTitulo.has(p)) puntos += 2;
      else if (enTexto.has(p)) puntos += 1;
    }
    if (puntos > 0 && (!mejor || puntos > mejor.puntos)) mejor = { ficha, puntos };
  }
  return mejor?.ficha ?? null;
}

/** La respuesta del buscador, o lo que dice Migue si no encontró nada. */
export function responderSinModelo(pregunta: string, fichas: readonly Ficha[], sinNada: RespuestaSinModelo): RespuestaSinModelo {
  const ficha = buscar(pregunta, fichas);
  if (!ficha) return sinNada;
  return { texto: ficha.texto, enlaces: ficha.enlace ? [ficha.enlace] : [], resuelta: true };
}
