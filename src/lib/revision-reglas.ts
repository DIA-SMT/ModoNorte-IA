import type { EstadoComercio, SeccionDeFicha } from "@prisma/client";
import { z } from "zod";

import { PLANTAS, RUBROS } from "@/lib/etiquetas";

/**
 * Las reglas de la revisión de cambios de una ficha ya aprobada, sin base.
 *
 * El alta la revisa una persona, y desde el 28/12/2026 los cambios también se
 * revisan: antes, un local aprobado podía cambiar el nombre, la foto o el
 * WhatsApp y se publicaba en el acto, en un sitio que firma la Municipalidad.
 * Viene de FerIA, con dos diferencias:
 *
 *  · **Quitar un dato no espera a nadie.** Si alguien borra su teléfono o su
 *    foto es porque no quiere que se vea más: se va del sitio en el acto.
 *  · **Se revisa por partes** (`SeccionDeFicha`), así una foto no espera a que
 *    una persona mire el nombre.
 */

/** Los campos de un local que ve cualquiera, y que por eso se revisan. */
export interface FichaPublica {
  nombre: string;
  rubro: keyof typeof RUBROS;
  planta: keyof typeof PLANTAS;
  numeroLocal: string;
  descripcion: string;
  horarios: string | null;
  whatsapp: string | null;
  telefono: string | null;
  instagram: string | null;
  sitioWeb: string | null;
  logo: string | null;
  imagenPortada: string | null;
}

export type CampoPublico = keyof FichaPublica;

/** Sólo los campos que cambian. */
export type DatosDeCambio = Partial<FichaPublica>;

export const CAMPOS_POR_SECCION: Record<
  SeccionDeFicha,
  readonly CampoPublico[]
> = {
  IDENTIDAD: ["nombre", "rubro", "planta", "numeroLocal"],
  CONTACTO: ["whatsapp", "telefono", "instagram", "sitioWeb"],
  TEXTOS: ["descripcion", "horarios"],
  LOGO: ["logo"],
  PORTADA: ["imagenPortada"],
};

export const SECCIONES = Object.keys(CAMPOS_POR_SECCION) as SeccionDeFicha[];

/** Las secciones, en pantalla. */
export const ETIQUETA_DE_SECCION: Record<SeccionDeFicha, string> = {
  IDENTIDAD: "Nombre, rubro y ubicación",
  CONTACTO: "Contacto",
  TEXTOS: "Descripción y horarios",
  LOGO: "Logo",
  PORTADA: "Foto de portada",
};

/** Los campos, en pantalla. */
export const ETIQUETA_DE_CAMPO: Record<CampoPublico, string> = {
  nombre: "Nombre",
  rubro: "Rubro",
  planta: "Planta",
  numeroLocal: "Número de local",
  descripcion: "Descripción",
  horarios: "Horarios",
  whatsapp: "WhatsApp",
  telefono: "Teléfono",
  instagram: "Instagram",
  sitioWeb: "Sitio web",
  logo: "Logo",
  imagenPortada: "Foto de portada",
};

/**
 * Lo que Migue puede publicar solo.
 *
 * El nombre, el rubro y la ubicación (con qué local está hablando el vecino) y
 * el contacto (a dónde le escribe, que es el dato que serviría para una
 * estafa) los aprueba siempre una persona.
 */
const SECCIONES_DE_MIGUE: readonly SeccionDeFicha[] = [
  "TEXTOS",
  "LOGO",
  "PORTADA",
];

export function migueLaMira(seccion: SeccionDeFicha): boolean {
  return SECCIONES_DE_MIGUE.includes(seccion);
}

/** Cuánto tiempo revisa sólo una persona después de bajar algo de Migue. */
export const DIAS_POR_PERSONA = 30;

export function hastaCuandoPorPersona(ahora: Date): Date {
  return new Date(ahora.getTime() + DIAS_POR_PERSONA * 24 * 60 * 60 * 1000);
}

/** ¿A este local lo revisa sólo una persona, por ahora? */
export function vaPorPersona(hasta: Date | null, ahora: Date): boolean {
  return hasta !== null && hasta > ahora;
}

/**
 * ¿Los cambios de este local se revisan de a uno? Sólo si está aprobado: lo
 * que no está publicado no lo ve nadie, y se revisa entero con el alta.
 */
export function seRevisanLosCambios(estado: EstadoComercio): boolean {
  return estado === "APROBADO";
}

// ---------------------------------------------------------------------------
// Qué va directo y qué espera
// ---------------------------------------------------------------------------

export interface Separacion {
  /** Lo que se quitó: se aplica ya. */
  directo: DatosDeCambio;
  /** Lo que tiene un valor nuevo, por sección: espera la revisión. */
  aRevisar: Partial<Record<SeccionDeFicha, DatosDeCambio>>;
}

/**
 * Compara lo publicado con lo que mandó el comerciante.
 *
 * Una sección que no aparece en `aRevisar` quedó igual que lo publicado: si
 * tenía un cambio esperando, el comerciante se arrepintió.
 */
export function separarCambios(
  publicado: FichaPublica,
  propuesto: FichaPublica,
): Separacion {
  const directo: Record<string, unknown> = {};
  const aRevisar: Partial<Record<SeccionDeFicha, DatosDeCambio>> = {};

  for (const seccion of SECCIONES) {
    const datos: Record<string, unknown> = {};
    for (const campo of CAMPOS_POR_SECCION[seccion]) {
      if (propuesto[campo] === publicado[campo]) continue;
      if (propuesto[campo] === null) directo[campo] = null;
      else datos[campo] = propuesto[campo];
    }
    if (Object.keys(datos).length > 0) aRevisar[seccion] = datos;
  }

  return { directo, aRevisar };
}

/** ¿Los dos cambios dicen lo mismo? Si es así, no hay nada nuevo que revisar. */
export function mismosDatos(uno: DatosDeCambio, otro: DatosDeCambio): boolean {
  const campos = Object.keys(uno) as CampoPublico[];
  return (
    campos.length === Object.keys(otro).length &&
    campos.every((campo) => campo in otro && uno[campo] === otro[campo])
  );
}

// ---------------------------------------------------------------------------
// Leer el JSON de la base
// ---------------------------------------------------------------------------

const textoONada = z.string().nullable();

const fichaPublicaSchema = z
  .object({
    nombre: z.string().min(1),
    rubro: z.enum(Object.keys(RUBROS) as [keyof typeof RUBROS]),
    planta: z.enum(Object.keys(PLANTAS) as [keyof typeof PLANTAS]),
    numeroLocal: z.string().min(1),
    descripcion: z.string().min(1),
    horarios: textoONada,
    whatsapp: textoONada,
    telefono: textoONada,
    instagram: textoONada,
    sitioWeb: textoONada,
    logo: textoONada,
    imagenPortada: textoONada,
  })
  .partial();

/**
 * Los datos de un cambio, validados, y **sólo los de su sección**: publicar un
 * cambio de logo no puede tocar el WhatsApp, diga lo que diga el JSON. `null`
 * si no se entiende o no trae nada.
 */
export function leerDatosDeCambio(
  seccion: SeccionDeFicha,
  json: unknown,
): DatosDeCambio | null {
  const leido = fichaPublicaSchema.safeParse(json);
  if (!leido.success) return null;

  const datos = Object.fromEntries(
    CAMPOS_POR_SECCION[seccion]
      .filter((campo) => leido.data[campo] !== undefined)
      .map((campo) => [campo, leido.data[campo]]),
  ) as DatosDeCambio;

  return Object.keys(datos).length > 0 ? datos : null;
}

/** Lo publicado, con los cambios que esperan encima: lo que edita el comerciante. */
export function conCambios<Ficha extends FichaPublica>(
  publicado: Ficha,
  cambios: ReadonlyArray<{ seccion: SeccionDeFicha; datos: unknown }>,
): Ficha {
  return cambios.reduce<Ficha>(
    (ficha, cambio) => ({
      ...ficha,
      ...leerDatosDeCambio(cambio.seccion, cambio.datos),
    }),
    publicado,
  );
}

/** ¿Lo publicado hoy es exactamente lo que trajo este cambio? */
export function sigueVigente(
  publicado: FichaPublica,
  datos: DatosDeCambio,
): boolean {
  return (Object.keys(datos) as CampoPublico[]).every(
    (campo) => publicado[campo] === datos[campo],
  );
}

/** Los mismos campos del cambio, con el valor que tiene la ficha. */
export function valoresActuales(
  publicado: FichaPublica,
  datos: DatosDeCambio,
): DatosDeCambio {
  return Object.fromEntries(
    (Object.keys(datos) as CampoPublico[]).map((campo) => [
      campo,
      publicado[campo],
    ]),
  ) as DatosDeCambio;
}

/**
 * ¿El texto trae un teléfono, un correo, una red o un enlace?
 *
 * El contacto lo aprueba siempre una persona. Si alcanzara con escribirlo en la
 * descripción para que lo publique Migue, esa regla no serviría de nada: por
 * eso se mira acá, sin preguntarle al modelo.
 */
export function traeContacto(texto: string): boolean {
  if (/https?:|www\.|@/i.test(texto)) return true;
  if (/\b[a-z0-9-]+\.(com|net|org|ar|io|app|me|link|shop|store|ly)\b/i.test(texto)) {
    return true;
  }
  // Siete dígitos o más, con espacios, puntos, guiones o paréntesis en el
  // medio. Un horario («9 a 13 y 17 a 21») no llega: lo cortan las letras.
  return (texto.match(/\+?\d[\d\s().-]{5,}\d/g) ?? []).some(
    (tramo) => tramo.replace(/\D/g, "").length >= 7,
  );
}
