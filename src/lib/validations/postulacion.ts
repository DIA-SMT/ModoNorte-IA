import { z } from "zod";

import { PLANTAS } from "@/lib/etiquetas";
import { casilla, email, textoOpcional } from "@/lib/validations/comunes";
import {
  altaConResponsableSchema,
  fichaDeComercioSchema,
  LARGOS_COMERCIO,
} from "@/lib/validations/comercio";
import { documentoOpcional } from "@/lib/validations/cuenta";

/**
 * La postulación de un local, que manda alguien sin cuenta.
 *
 * Es el alta más lo que en el alta ya se sabe: quién es la persona. El lugar
 * dentro del edificio es opcional: se puede postular quien todavía no tiene un
 * puesto, y el definitivo lo pone la Municipalidad al aceptar.
 */
export const postulacionSchema = altaConResponsableSchema
  .pick({
    responsable: true,
    nombre: true,
    rubro: true,
    descripcion: true,
    whatsapp: true,
    instagram: true,
  })
  .extend({
    documento: documentoOpcional.refine((valor) => valor !== null, {
      message: "Escribí tu DNI o tu CUIL.",
    }),
    email,
    planta: z.preprocess(
      (valor) => (valor === "" || valor === undefined ? null : valor),
      z
        .enum(Object.keys(PLANTAS) as [keyof typeof PLANTAS], {
          errorMap: () => ({ message: "Elegí una planta de la lista." }),
        })
        .nullable(),
    ),
    numeroLocal: textoOpcional(
      LARGOS_COMERCIO.numeroLocal,
      "El número de local",
    ),
    aceptaCondiciones: casilla.refine((valor) => valor, {
      message: "Para postularte tenés que aceptar cómo se usan tus datos.",
    }),
  });

export type DatosDePostulacion = Omit<
  z.infer<typeof postulacionSchema>,
  "aceptaCondiciones" | "documento"
> & { documento: string };

export const CAMPOS_DE_POSTULACION = [
  "responsable",
  "documento",
  "email",
  "whatsapp",
  "nombre",
  "rubro",
  "descripcion",
  "instagram",
  "planta",
  "numeroLocal",
] as const;

/** El lugar que asigna quien acepta: acá sí es obligatorio. */
export const lugarSchema = fichaDeComercioSchema.pick({
  planta: true,
  numeroLocal: true,
});
