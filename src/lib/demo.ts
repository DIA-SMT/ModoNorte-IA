import { esCorreoDeDemo } from "@/lib/demo-cuentas";

/**
 * Accesos de demostración: si existen, y hasta cuándo.
 *
 * La Dirección quiere probar la plataforma **en producción** entrando con un
 * clic a cada panel. En FerIA un panel así quedó prendido en un deploy el
 * 23/10/2026 y durante semanas cualquiera que abría `/ingresar` se hacía ADMIN
 * (ver `src/lib/accesos-demo.ts` de aquel repositorio). Allá la salida fue
 * prohibirlo en producción; acá producción es justamente el pedido, así que
 * las barreras son otras, y son cuatro:
 *
 *  1. **Apagado por defecto y con dos variables.** `DEMO_LLAVE` y
 *     `DEMO_VENCE`, las dos sin `NEXT_PUBLIC_`: sólo las lee el servidor y no
 *     entran en ningún bundle. Con una sola, o con cualquiera mal escrita, la
 *     demostración no existe. No hay un `=true` que alguien pueda dejar
 *     puesto.
 *  2. **Vence sola.** Lo que falló en FerIA no fue prender el panel sino
 *     depender de que alguien se acordara de apagarlo. Acá no hay nada que
 *     recordar: pasada `DEMO_VENCE`, el enlace, los botones y las sesiones
 *     abiertas dejan de valer sin que nadie toque el servidor.
 *  3. **La fecha no puede estar lejos.** Con más de 31 días por delante se
 *     considera APAGADA: una fecha lejana es el mismo olvido con otro nombre
 *     («la pongo a fin de año y listo»). Para seguir probando hay que volver a
 *     escribirla, que es volver a decidirlo.
 *  4. **Los botones no son para cualquiera.** Sólo los ve el navegador que
 *     antes abrió un enlace secreto (`/demo/<llave>`, ver
 *     `src/lib/demo-enlace.ts`). Sin ese paso, `/ingresar` es la de siempre.
 *
 * Este archivo es lógica pura más la lectura del entorno, y **lo importa el
 * middleware**, que corre en el runtime Edge: nada de `node:crypto` ni de la
 * base acá.
 */

/** Menos que esto se puede adivinar probando. `openssl rand -hex 32` da 64. */
export const LARGO_MINIMO_DE_LLAVE = 32;

/** Más que esto no es una llave: es un error de pegado. */
const LARGO_MAXIMO_DE_LLAVE = 256;

/** Cuántos días por delante puede estar `DEMO_VENCE`, como mucho. */
export const DIAS_MAXIMOS_DE_DEMO = 31;

/**
 * Cuánto vale la activación de un navegador.
 *
 * Doce horas: una jornada de pruebas. Si el enlace se abrió en una máquina
 * prestada, a la mañana siguiente esa máquina ya no muestra los botones.
 */
export const HORAS_DE_ACTIVACION = 12;

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

/**
 * La llave viaja como un tramo de la URL: sólo letras, números, `-` y `_`.
 * Con una `/`, un `%` o un espacio el enlace no llegaría nunca tal cual, y la
 * demostración quedaría «prendida» sin que el enlace ande.
 */
const FORMA_DE_LLAVE = /^[A-Za-z0-9_-]+$/;

/**
 * Fecha y hora ISO **con zona**: `2026-12-28T23:59:00-03:00` o terminada en
 * `Z`. Sin zona no se acepta: `new Date("2026-12-28T23:59")` se interpreta con
 * la hora del servidor, que en la VPS es UTC, y la demostración se apagaría
 * tres horas antes de lo que quiso quien la escribió —o tres después—.
 */
const FORMA_DE_FECHA =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export type MotivoDeApagado =
  /** Ninguna de las dos variables: el estado normal del sitio. */
  | "sin-configurar"
  /** Una sola de las dos. */
  | "incompleta"
  | "llave-corta"
  /** Demasiado larga o con caracteres que no pueden ir en una URL. */
  | "llave-invalida"
  /** No es una fecha, o no dice la zona. */
  | "fecha-invalida"
  | "vencida"
  /** A más de `DIAS_MAXIMOS_DE_DEMO` días. */
  | "demasiado-lejos";

export type EstadoDeLaDemo =
  | { existe: true; llave: string; vence: Date }
  | { existe: false; motivo: MotivoDeApagado };

function apagada(motivo: MotivoDeApagado): EstadoDeLaDemo {
  return { existe: false, motivo };
}

/**
 * ¿Existe la demostración en este instante?
 *
 * Existe sólo si se cumple **todo**; cualquier otra combinación es «no
 * existe». No hay un caso «casi»: una llave corta con una fecha buena no da
 * una demostración débil, da ninguna.
 */
export function estadoDeLaDemo(
  env: { DEMO_LLAVE?: string | undefined; DEMO_VENCE?: string | undefined },
  ahora: Date,
): EstadoDeLaDemo {
  const llave = env.DEMO_LLAVE?.trim() ?? "";
  const fecha = env.DEMO_VENCE?.trim() ?? "";

  if (!llave && !fecha) return apagada("sin-configurar");
  if (!llave || !fecha) return apagada("incompleta");

  if (llave.length < LARGO_MINIMO_DE_LLAVE) return apagada("llave-corta");
  if (llave.length > LARGO_MAXIMO_DE_LLAVE || !FORMA_DE_LLAVE.test(llave)) {
    return apagada("llave-invalida");
  }

  if (!FORMA_DE_FECHA.test(fecha)) return apagada("fecha-invalida");
  const vence = new Date(fecha);
  // `2026-13-45T…` pasa la forma y no es una fecha.
  if (Number.isNaN(vence.getTime())) return apagada("fecha-invalida");

  const falta = vence.getTime() - ahora.getTime();
  if (falta <= 0) return apagada("vencida");
  if (falta > DIAS_MAXIMOS_DE_DEMO * DIA) return apagada("demasiado-lejos");

  return { existe: true, llave, vence };
}

const AVISOS: Partial<Record<MotivoDeApagado, string>> = {
  incompleta:
    "hay una sola de DEMO_LLAVE y DEMO_VENCE: hacen falta las dos. La demostración está APAGADA.",
  "llave-corta": `DEMO_LLAVE tiene menos de ${LARGO_MINIMO_DE_LLAVE} caracteres. La demostración está APAGADA. Generá una con: openssl rand -hex 32`,
  "llave-invalida":
    "DEMO_LLAVE sólo puede llevar letras, números, - y _ (va en una URL). La demostración está APAGADA.",
  "fecha-invalida":
    "DEMO_VENCE no es una fecha ISO con zona (ej. 2026-12-28T23:59:00-03:00). La demostración está APAGADA.",
  vencida:
    "DEMO_VENCE ya pasó: la demostración está APAGADA. Borrá DEMO_LLAVE y DEMO_VENCE del .env.",
  "demasiado-lejos": `DEMO_VENCE está a más de ${DIAS_MAXIMOS_DE_DEMO} días: la demostración está APAGADA. Una fecha lejana es un olvido esperando a pasar; poné una más cercana.`,
};

const ultimoAviso = new Map<MotivoDeApagado, number>();

/**
 * Deja dicho en el log por qué la demostración está apagada cuando alguien
 * quiso prenderla. Como mucho una vez por hora por motivo: esto se evalúa en
 * cada petición. **Nunca escribe la llave**, ni entera ni un pedazo.
 */
function avisar(motivo: MotivoDeApagado, ahora: Date): void {
  const texto = AVISOS[motivo];
  if (!texto) return;

  const anterior = ultimoAviso.get(motivo);
  if (anterior !== undefined && ahora.getTime() - anterior < HORA) return;

  ultimoAviso.set(motivo, ahora.getTime());
  console.warn(`[demo] ${texto}`);
}

/**
 * El estado de la demostración según el entorno de este proceso, ahora.
 *
 * Se evalúa **en cada llamada** y no una vez al arrancar: el vencimiento tiene
 * que cortar solo, a su hora, sin reiniciar nada. Las dos variables son de
 * ejecución —no llevan `NEXT_PUBLIC_`, así que Next no las copia al
 * compilar—: cambian con editar el `.env` y reiniciar el proceso, sin volver a
 * construir.
 */
export function demoActual(ahora: Date = new Date()): EstadoDeLaDemo {
  const estado = estadoDeLaDemo(
    {
      DEMO_LLAVE: process.env.DEMO_LLAVE,
      DEMO_VENCE: process.env.DEMO_VENCE,
    },
    ahora,
  );

  if (!estado.existe) avisar(estado.motivo, ahora);
  return estado;
}

/**
 * Hasta cuándo vale la activación de un navegador que abre el enlace ahora:
 * lo que venza primero entre la demostración y las doce horas.
 */
export function venceLaActivacion(venceLaDemo: Date, ahora: Date): Date {
  return new Date(
    Math.min(
      venceLaDemo.getTime(),
      ahora.getTime() + HORAS_DE_ACTIVACION * HORA,
    ),
  );
}

/**
 * ¿La demostración sostiene esta sesión?
 *
 * Es la regla del punto más delicado: **una sesión de demostración no
 * sobrevive a la demostración**. El token de sesión dura tres días y se
 * renueva solo; sin esto, quien entró como ADMIN de demostración el último día
 * seguiría adentro, renovando, mucho después de que el enlace y los botones
 * hayan desaparecido. Una cuenta común no depende de nada de esto.
 *
 * Hacen falta **las dos cosas**: que la demostración exista ahora y que este
 * navegador tenga la activación vigente (la cookie del enlace secreto). Lo
 * segundo no es redundante, y cierra dos agujeros que lo primero deja:
 *
 *  · **Una sesión que resucita.** El middleware renueva el token en cualquier
 *    visita, también con la demostración apagada (no consulta la base, no
 *    sabe de quién es). Alguien que hoy entra como ADMIN de demostración
 *    podría mantener vivo ese token visitando la portada cada dos días y, el
 *    día que se prenda **otra** demostración —con otra llave, que no conoce—,
 *    volver a estar adentro. Con esta regla no: su activación venció a las
 *    doce horas y quedó atada a la llave vieja.
 *  · **Un enlace que se filtró.** Cambiar `DEMO_LLAVE` invalida las
 *    activaciones, y con ellas las sesiones ya abiertas, en el acto.
 *
 * Lo que cuesta: una sesión de demostración dura lo que dura la activación,
 * doce horas; después hay que abrir el enlace otra vez y volver a entrar con
 * un clic.
 *
 * La aplica `leerSesion` (src/lib/session.ts), que es por donde pasa toda
 * lectura de sesión con base.
 */
export function laDemoSostieneLaSesion(
  email: string,
  estado: EstadoDeLaDemo,
  /** ¿Este navegador trae una activación vigente de la llave actual? */
  navegadorActivado: boolean,
): boolean {
  if (!esCorreoDeDemo(email)) return true;
  return estado.existe && navegadorActivado;
}

// --------------------------------------------------------------------------
// Comparar la llave
// --------------------------------------------------------------------------

/**
 * La huella de una llave: su SHA-256, en hexadecimal.
 *
 * Sirve para dos cosas:
 *
 *  · **Comparar sin filtrar por tiempo.** Lo que se compara no es la llave
 *    contra lo que mandó el visitante, sino las huellas de las dos. Quien
 *    prueba llaves no controla la huella de la suya, así que cuánto tarda la
 *    comparación no le dice cuántos caracteres acertó.
 *  · **Atar cada activación a la llave que la dio.** La huella viaja adentro
 *    del token de la cookie (`src/lib/demo-token.ts`): si el enlace se filtra
 *    y se cambia `DEMO_LLAVE`, los navegadores activados con la vieja dejan de
 *    ver los botones en el acto, sin esperar las doce horas.
 *
 * Usa `crypto.subtle` y no `node:crypto` porque esto corre también en el
 * middleware (runtime Edge), donde los módulos de Node no existen.
 */
export async function huellaDeLlave(llave: string): Promise<string> {
  const bytes = new TextEncoder().encode(`mercado-demo:${llave}`);
  const resumen = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(resumen, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/**
 * Compara dos huellas recorriéndolas enteras, sin salir en la primera
 * diferencia. Es el equivalente de `timingSafeEqual` (ver `mismoEstado` en
 * src/lib/cidituc.ts) para un runtime donde esa función no está.
 */
export function mismaHuella(una: string, otra: string): boolean {
  if (una.length !== otra.length) return false;

  let diferencia = 0;
  for (let i = 0; i < una.length; i++) {
    diferencia |= una.charCodeAt(i) ^ otra.charCodeAt(i);
  }

  return diferencia === 0;
}

/** ¿Lo que vino en el enlace es la llave? En tiempo constante. */
export async function llaveCoincide(
  candidata: string,
  llave: string,
): Promise<boolean> {
  // Una candidata enorme no es un intento: es alguien midiendo. No se le
  // calcula nada.
  if (!candidata || candidata.length > LARGO_MAXIMO_DE_LLAVE) return false;

  const [a, b] = await Promise.all([
    huellaDeLlave(candidata),
    huellaDeLlave(llave),
  ]);
  return mismaHuella(a, b);
}
