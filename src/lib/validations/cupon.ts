import { z } from "zod";

import { validarVigencia } from "@/lib/cupones-reglas";
import { desdeFechaHoraLocal } from "@/lib/fechas";
import {
  entero,
  enteroOpcional,
  texto,
  textoOpcional,
} from "@/lib/validations/comunes";

/**
 * Los datos de un cupón, como los carga el comerciante.
 *
 * Acá sólo está lo que se puede decidir mirando el formulario. Las reglas que
 * dependen de lo que ya hay en la base —el cupo contra los canjes hechos, los
 * campos que quedan fijos, si se puede editar— están en
 * `src/lib/cupones-reglas.ts` y las aplica la Server Action.
 */

/** Hasta cuánto puede medir cada texto. Los usa también el formulario. */
export const LARGOS_CUPON = {
  titulo: 60,
  detalle: 200,
  /** Tiene que entrar en el sello redondo de la tarjeta. */
  sello: 10,
  condiciones: 600,
  diasYHorarios: 80,
} as const;

export const CUPO_MAXIMO = 100_000;
export const LIMITE_POR_PERSONA_MAXIMO = 10;
/** El precio más alto que se le puede poner a un cupón, en Tucus del local. */
export const TUCUS_POR_CANJE_MAXIMO = 100_000;

/**
 * Fecha y hora de un `<input type="datetime-local">`, leída en hora de
 * Tucumán y convertida al instante que se guarda (ver `desdeFechaHoraLocal`).
 */
function fechaHora(etiqueta: string) {
  return z
    .string({ required_error: `${etiqueta} es obligatoria.` })
    .trim()
    .min(1, `${etiqueta} es obligatoria.`)
    .transform((valor, ctx) => {
      const instante = desdeFechaHoraLocal(valor);
      if (!instante) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${etiqueta} no es una fecha y hora válida.`,
        });
        return z.NEVER;
      }
      return instante;
    });
}

export const cuponSchema = z
  .object({
    titulo: texto(3, LARGOS_CUPON.titulo, "El título"),
    detalle: texto(5, LARGOS_CUPON.detalle, "El detalle"),
    sello: texto(1, LARGOS_CUPON.sello, "El sello"),
    condiciones: textoOpcional(LARGOS_CUPON.condiciones, "Las condiciones"),
    vigenteDesde: fechaHora("La fecha de inicio"),
    vigenteHasta: fechaHora("La fecha de finalización"),
    diasYHorarios: textoOpcional(
      LARGOS_CUPON.diasYHorarios,
      "Los días y horarios",
    ),
    // Vacío es «sin tope». Cero no se acepta: un cupón que no admite ningún
    // canje nace agotado, y para eso está no publicarlo.
    cupoTotal: enteroOpcional(1, CUPO_MAXIMO, "El cupo"),
    limitePorUsuario: entero(
      1,
      LIMITE_POR_PERSONA_MAXIMO,
      "El límite por persona",
    ),
    // Vacío es «de regalo». El formulario lo vacía cuando se elige Regalo.
    tucusPorCanje: enteroOpcional(
      1,
      TUCUS_POR_CANJE_MAXIMO,
      "El precio en Tucus",
    ),
  })
  .superRefine((datos, ctx) => {
    const vigencia = validarVigencia(datos.vigenteDesde, datos.vigenteHasta);
    if (!vigencia.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vigenteHasta"],
        message: vigencia.motivo,
      });
    }
  });

export type DatosDeCupon = z.infer<typeof cuponSchema>;

/** Los nombres de los campos, para leerlos del formulario. */
export const CAMPOS_DE_CUPON = [
  "titulo",
  "detalle",
  "sello",
  "condiciones",
  "vigenteDesde",
  "vigenteHasta",
  "diasYHorarios",
  "cupoTotal",
  "limitePorUsuario",
  "tucusPorCanje",
] as const satisfies ReadonlyArray<keyof DatosDeCupon>;
