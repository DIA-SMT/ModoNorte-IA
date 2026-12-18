import type { EnlaceMigue } from "./enlaces";
import type { ResultadoConsulta } from "./registro";

/** Lo que devuelven los dos flujos: lo que ve la persona y lo que va al registro y al tablero. */
export interface RespuestaMigue {
  respuesta: string;
  enlaces: EnlaceMigue[];
  resultado: ResultadoConsulta;
  /** Para el tablero: la persona recibió una respuesta con contenido. */
  resuelta: boolean;
  modelo: string | null;
  tokensEntrada: number | null;
  tokensSalida: number | null;
}
