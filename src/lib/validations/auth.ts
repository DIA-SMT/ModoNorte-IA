import { z } from "zod";

import { email } from "@/lib/validations/comunes";

/**
 * Credenciales del formulario de ingreso.
 *
 * La contraseña sólo se valida como «no vacía»: las reglas de largo son para
 * cuando se *elige* una, no para cuando se prueba. Rechazar acá una contraseña
 * corta le diría a quien intenta cuáles no vale la pena probar.
 */
export const credencialesSchema = z.object({
  email,
  password: z.string().min(1, "Ingresá tu contraseña."),
});

export type Credenciales = z.infer<typeof credencialesSchema>;
