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
  whatsapp,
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

/**
 * El navegador manda los saltos de línea como `\r\n` y lo que escribe la IA
 * viene con `\n`. Se guardan siempre igual: si no, volver a guardar la misma
 * descripción parecería un cambio, y los cambios se revisan.
 */
const descripcion = z.preprocess(
  (valor) =>
    typeof valor === "string" ? valor.replace(/\r\n?/g, "\n") : valor,
  texto(10, LARGOS_COMERCIO.descripcion, "La descripción"),
);

/** Los datos de la ficha, sin las imágenes (que viajan como archivos). */
export const fichaDeComercioSchema = z.object({
  nombre: texto(2, LARGOS_COMERCIO.nombre, "El nombre del local"),
  rubro: z.enum(RUBROS_VALIDOS, {
    errorMap: () => ({ message: "Elegí el rubro del local." }),
  }),
  descripcion,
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

/**
 * El alta: lo mínimo para revisarla y publicarla, y la aceptación de las
 * condiciones.
 *
 * Es más corta que la ficha a propósito, como la de FerIA: el logo, la portada,
 * los horarios y el CUIT se cargan después, en «Ficha del local». El WhatsApp
 * acá es obligatorio —en la ficha no— porque es la forma de contactar a quien
 * pide el alta.
 *
 * Al responsable no se lo pide siempre: con CiDiTuc sale de la cuenta, y la
 * acción ni mira lo que venga en el formulario.
 */
export const altaDeComercioSchema = fichaDeComercioSchema
  .pick({
    nombre: true,
    rubro: true,
    descripcion: true,
    planta: true,
    numeroLocal: true,
    telefono: true,
    instagram: true,
    sitioWeb: true,
  })
  .extend({
    whatsapp,
    aceptaCondiciones: casilla.refine((valor) => valor, {
      message:
        "Para pedir el alta tenés que aceptar las condiciones de adhesión.",
    }),
  });

/** Para las cuentas que no vienen de CiDiTuc: además, quién responde. */
export const altaConResponsableSchema = altaDeComercioSchema.extend({
  responsable: fichaDeComercioSchema.shape.responsable,
});

export const CAMPOS_DEL_ALTA = [
  "nombre",
  "rubro",
  "descripcion",
  "planta",
  "numeroLocal",
  "whatsapp",
  "telefono",
  "instagram",
  "sitioWeb",
  "responsable",
] as const satisfies ReadonlyArray<keyof FichaDeComercio>;
