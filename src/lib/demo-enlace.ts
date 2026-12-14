import { nombreCookie } from "@/lib/cookies";
import {
  huellaDeLlave,
  llaveCoincide,
  venceLaActivacion,
  type EstadoDeLaDemo,
} from "@/lib/demo";
import { emitirTokenDeDemo } from "@/lib/demo-token";

/**
 * El enlace secreto: `/demo/<llave>`.
 *
 * Abrirlo es lo que le permite a **un** navegador ver los botones de
 * demostración en `/ingresar`. Planta una cookie firmada y manda a la pantalla
 * de ingreso; no abre ninguna sesión.
 *
 * **Lo resuelve el middleware, y no hay ninguna ruta en `src/app/demo`.** Es
 * a propósito, y es la única forma de cumplir la regla que importa: un enlace
 * equivocado —o la demostración apagada— tiene que responder **exactamente**
 * lo mismo que una dirección que no existe, sin una sola pista de que acá hay
 * algo. Un route handler no puede: su «no encontrado» es un 404 pelado, sin
 * cuerpo ni las cabeceras de la página de «no encontramos esa página» (se
 * probó: 0 bytes contra los 60 KB del 404 del sitio), y cualquiera que compare
 * las dos respuestas sabe que `/demo/…` existe. Acá, cuando la llave no
 * coincide, el middleware no hace nada y la petición sigue de largo hasta el
 * 404 de siempre, porque de verdad no hay ruta.
 *
 * Es lógica sin `NextResponse`, para poder probarla: recibe lo que el
 * middleware sabe de la petición y devuelve qué cookie plantar, o `null`.
 */

export const COOKIE_DEMO = nombreCookie("mercado_demo");

const PREFIJO = "/demo/";

/**
 * El tramo que viene después de `/demo/`, si la ruta es exactamente
 * `/demo/<algo>`. Con más tramos (`/demo/a/b`) o sin ninguno no es un enlace:
 * devuelve `null` y la petición sigue su camino.
 */
export function llaveDelCamino(pathname: string): string | null {
  if (!pathname.startsWith(PREFIJO)) return null;

  const resto = pathname.slice(PREFIJO.length);
  if (!resto || resto.includes("/")) return null;

  return resto;
}

export interface ActivacionDeDemo {
  /** El valor de la cookie: el token firmado. */
  token: string;
  /** Segundos de vida de la cookie: los mismos que le quedan al token. */
  maxAge: number;
}

/**
 * ¿Esta petición activa la demostración en el navegador que la hace?
 *
 * Devuelve `null` —o sea: «acá no pasó nada, que siga hasta el 404»— en todos
 * los casos menos uno. El orden importa:
 *
 *  1. Sólo `GET` a `/demo/<algo>`. Un `HEAD` o un `POST` no activan nada.
 *  2. La demostración tiene que existir **ahora**.
 *  3. El tope de ritmo se cuenta **antes** de comparar y para todos los
 *     intentos, también los buenos (ver `src/actions/auth.ts`): una llave de
 *     32 caracteres al azar no se adivina, y con el tope tampoco se puede
 *     intentar. Quien lo supera recibe el mismo 404 aunque traiga la llave
 *     correcta.
 *  4. La comparación, en tiempo constante.
 *
 * La llave no se escribe en ningún log: ni la buena ni la que mandaron.
 */
export async function resolverEnlaceDeDemo({
  metodo,
  pathname,
  origen,
  estado,
  ahora,
  superaTope,
}: {
  metodo: string;
  pathname: string;
  /** De dónde viene la petición (`origenDeRed`), para el tope. */
  origen: string;
  estado: EstadoDeLaDemo;
  ahora: Date;
  superaTope: (clave: string, ahora?: number) => boolean;
}): Promise<ActivacionDeDemo | null> {
  if (metodo !== "GET") return null;

  const candidata = llaveDelCamino(pathname);
  if (candidata === null) return null;

  if (!estado.existe) return null;
  if (superaTope(origen, ahora.getTime())) return null;
  if (!(await llaveCoincide(candidata, estado.llave))) return null;

  const vence = venceLaActivacion(estado.vence, ahora);
  const token = await emitirTokenDeDemo({
    huella: await huellaDeLlave(estado.llave),
    vence,
    ahora,
  });

  return {
    token,
    maxAge: Math.max(1, Math.floor((vence.getTime() - ahora.getTime()) / 1000)),
  };
}
