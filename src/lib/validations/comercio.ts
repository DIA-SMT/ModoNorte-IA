import { z } from "zod";

import { enlaceInstagram, enlaceSitioWeb } from "@/lib/contacto";
import { normalizarCuit } from "@/lib/cuit";
import { PLANTAS, RUBROS } from "@/lib/etiquetas";
import {
  casilla,
  instagramOpcional,
  telefonoOpcional,
  texto,
  textoOpcional,
  whatsappOpcional,
} from "@/lib/validations/comunes";

/**
 * La ficha de un local: lo que se pide en el alta y se edita en el panel.
 *
 * Los topes de largo están también en el formulario (`maxLength`), pero el que
 * vale es éste: al formulario lo puede saltear cualquiera.
 */

/** Hasta cuánto puede medir cada texto. Los usa también el formulario. */
export const LARGOS_COMERCIO = {
  nombre: 80,
  descripcion: 400,
  numeroLocal: 20,
  horarios: 120,
  responsable: 120,
} as const;

const RUBROS_VALIDOS = Object.keys(RUBROS) as [
  keyof typeof RUBROS,
  ...Array<keyof typeof RUBROS>,
];

const PLANTAS_VALIDAS = Object.keys(PLANTAS) as [
  keyof typeof PLANTAS,
  ...Array<keyof typeof PLANTAS>,
];

/**
 * CUIT opcional: vacío es `null`; si se escribe, tiene que ser válido entero,
 * con su dígito verificador. Se guarda en once dígitos, sin guiones.
 */
const cuitOpcional = z
  .string()
  .trim()
  .max(20, "El CUIT es demasiado largo.")
  .optional()
  .transform((valor, ctx) => {
    if (!valor) return null;

    const normalizado = normalizarCuit(valor);
    if (!normalizado) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Ese CUIT no es válido. Revisá los once números, por ejemplo 20-12345678-6.",
      });
      return z.NEVER;
    }
    return normalizado;
  });

/**
 * Sitio web opcional. Si vino sin protocolo se le agrega `https://`, igual que
 * en `sitioWebOpcional`; la diferencia es que acá la dirección tiene que pasar
 * por `enlaceSitioWeb`, que es más estricta que «se puede parsear».
 */
const sitioWebEnlazable = z
  .string()
  .trim()
  .max(200, "El sitio web es demasiado largo.")
  .optional()
  .transform((valor, ctx) => {
    if (!valor) return null;

    const conProtocolo = /^https?:\/\//i.test(valor)
      ? valor
      : `https://${valor}`;
    if (!enlaceSitioWeb(conProtocolo)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "El sitio web no es una dirección válida. Por ejemplo: www.milocal.com.ar.",
      });
      return z.NEVER;
    }
    return conProtocolo;
  });

/** Los datos de la ficha, sin las imágenes (que viajan como archivos). */
export const fichaDeComercioSchema = z.object({
  nombre: texto(2, LARGOS_COMERCIO.nombre, "El nombre del local"),
  rubro: z.enum(RUBROS_VALIDOS, {
    errorMap: () => ({ message: "Elegí el rubro del local." }),
  }),
  descripcion: texto(10, LARGOS_COMERCIO.descripcion, "La descripción"),
  planta: z.enum(PLANTAS_VALIDAS, {
    errorMap: () => ({ message: "Elegí en qué planta está el local." }),
  }),
  numeroLocal: texto(1, LARGOS_COMERCIO.numeroLocal, "El número de local"),
  horarios: textoOpcional(LARGOS_COMERCIO.horarios, "Los horarios"),
  whatsapp: whatsappOpcional,
  telefono: telefonoOpcional,
  /*
    Éste y el sitio web se vuelven a mirar con las mismas funciones que arman
    el enlace en la página pública (src/lib/contacto.ts). Si acá se aceptara
    algo que allá se descarta, el comerciante guardaría su Instagram, no lo
    vería publicado y nadie le diría por qué.
  */
  instagram: instagramOpcional.refine(
    (valor) => valor === null || enlaceInstagram(valor) !== null,
    {
      message:
        "Ese usuario de Instagram no es válido. Escribilo como figura en tu perfil, por ejemplo @milocal.",
    },
  ),
  sitioWeb: sitioWebEnlazable,
  responsable: texto(3, LARGOS_COMERCIO.responsable, "El nombre del responsable"),
  cuit: cuitOpcional,
});

export type FichaDeComercio = z.infer<typeof fichaDeComercioSchema>;

/** Los nombres de los campos de texto de la ficha, para leerlos del formulario. */
export const CAMPOS_DE_FICHA = [
  "nombre",
  "rubro",
  "descripcion",
  "planta",
  "numeroLocal",
  "horarios",
  "whatsapp",
  "telefono",
  "instagram",
  "sitioWeb",
  "responsable",
  "cuit",
] as const satisfies ReadonlyArray<keyof FichaDeComercio>;

/** El alta: la ficha más la aceptación de las condiciones de adhesión. */
export const altaDeComercioSchema = fichaDeComercioSchema.extend({
  aceptaCondiciones: casilla.refine((valor) => valor, {
    message: "Para pedir el alta tenés que aceptar las condiciones de adhesión.",
  }),
});
