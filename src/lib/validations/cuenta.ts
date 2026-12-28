import { z } from "zod";

import { claveDeDocumento } from "@/lib/cidituc";
import { CLAVE_MAXIMA, CLAVE_MINIMA } from "@/lib/claves";
import { normalizarCuit } from "@/lib/cuit";
import { email, texto } from "@/lib/validations/comunes";

/**
 * Lo que se valida de una cuenta: el alta por invitación que hace la
 * administración y el cambio de clave que hace cada quien.
 */

/**
 * Documento o CUIL opcional de la cuenta invitada. Vacío es `null`.
 *
 * Se guarda en dígitos, que es como lo manda CiDiTuc y como lo busca
 * `cuentaPorDocumento`. Se acepta con puntos, guiones o espacios porque así se
 * lo copia de un papel. Un CUIL (11 dígitos) se valida con su dígito
 * verificador: es la identidad con la que esa persona va a entrar a ESTA
 * cuenta por CiDiTuc, y un dígito cambiado se la abriría a otra.
 */
export const documentoOpcional = z
  .string()
  .trim()
  .max(20, "El documento es demasiado largo.")
  .optional()
  .transform((valor, ctx) => {
    if (!valor) return null;

    const invalido = (): never => {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Escribí el DNI (7 u 8 números) o el CUIL completo (11 números).",
      });
      return z.NEVER;
    };

    if (!/^[\d.\-\s]+$/.test(valor)) return invalido();
    const digitos = valor.replace(/\D/g, "");

    if (digitos.length === 11) {
      return normalizarCuit(digitos) ?? invalido();
    }
    if (digitos.length < 7 || digitos.length > 8) return invalido();
    // Un «00000000» no es de nadie y no se podría buscar.
    if (!claveDeDocumento(digitos)) return invalido();

    return digitos;
  });

export const CAMPOS_DE_CUENTA_NUEVA = ["nombre", "email", "documento"] as const;

/** La cuenta de comerciante que crea la administración. */
export const cuentaNuevaSchema = z.object({
  nombre: texto(3, 120, "El nombre y apellido"),
  email,
  documento: documentoOpcional,
});

export type CuentaNueva = z.infer<typeof cuentaNuevaSchema>;

export const CAMPOS_DE_CAMBIO_DE_CLAVE = [
  "actual",
  "nueva",
  "repetida",
] as const;

/**
 * El cambio de clave.
 *
 * La actual sólo se pide «no vacía», como en el ingreso: sus reglas son las de
 * cuando se la eligió. La nueva no se recorta (`trim`): un espacio al final es
 * parte de lo que la persona escribió, y sacárselo acá haría que después no
 * pudiera entrar con lo que cree que eligió.
 *
 * Que la nueva sea distinta de la actual se mira acá comparando los textos
 * —para avisar rápido—; contra el hash guardado lo mira la acción.
 */
export const cambioDeClaveSchema = z
  .object({
    actual: z
      .string({ required_error: "Escribí tu contraseña actual." })
      .min(1, "Escribí tu contraseña actual.")
      .max(CLAVE_MAXIMA, "La contraseña actual es demasiado larga."),
    nueva: z
      .string({ required_error: "Escribí la contraseña nueva." })
      .min(
        CLAVE_MINIMA,
        `La contraseña nueva tiene que tener al menos ${CLAVE_MINIMA} caracteres.`,
      )
      .max(
        CLAVE_MAXIMA,
        `La contraseña nueva no puede superar los ${CLAVE_MAXIMA} caracteres.`,
      ),
    repetida: z.string({ required_error: "Repetí la contraseña nueva." }),
  })
  .superRefine((datos, ctx) => {
    if (datos.nueva !== datos.repetida) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["repetida"],
        message: "No coincide con la contraseña nueva.",
      });
    }
    if (datos.nueva === datos.actual) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["nueva"],
        message: "La contraseña nueva tiene que ser distinta de la actual.",
      });
    }
  });
