import { RUTA_INGRESO, RUTA_POSTULACION } from "@/lib/destinos";

/**
 * Lo que se le escribe por WhatsApp a quien se postuló.
 *
 * El sistema no manda nada solo: arma el texto, y la persona de la
 * administración lo revisa y lo envía. La clave temporal no va en el mensaje a
 * propósito: se pasa aparte.
 */

interface Destinatario {
  responsable: string;
  nombre: string;
}

export function mensajeDeAceptacion(
  { responsable, nombre, email }: Destinatario & { email: string },
  origen: string,
): string {
  return (
    `¡Hola, ${responsable}! Te escribimos de la Municipalidad de San Miguel de Tucumán. ` +
    `Aceptamos la postulación de «${nombre}» en el Mercado del Norte y ya aparece en el directorio de MODO NORTE+.\n\n` +
    `Para entrar a tu panel: ${origen}${RUTA_INGRESO}\n` +
    `Tu correo de ingreso: ${email}\n` +
    `La clave temporal te la pasamos aparte. La primera vez que entres te va a pedir que la cambies.`
  );
}

export function mensajeDeRechazo(
  { responsable, nombre }: Destinatario,
  motivo: string,
  origen: string,
): string {
  return (
    `Hola, ${responsable}. Te escribimos de la Municipalidad de San Miguel de Tucumán. ` +
    `Revisamos la postulación de «${nombre}» para el Mercado del Norte y por ahora no la pudimos aceptar.\n\n` +
    `Motivo: ${motivo}\n\n` +
    `Si lo podés resolver, postulate de nuevo acá: ${origen}${RUTA_POSTULACION}`
  );
}
