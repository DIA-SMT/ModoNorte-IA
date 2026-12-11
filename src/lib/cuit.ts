/**
 * CUIT: forma y dígito verificador.
 *
 * El CUIT del alta es opcional y no se publica: lo mira la Municipalidad al
 * revisar el pedido. Si se carga, se valida entero —no sólo que sean once
 * números— porque un CUIT con un dígito cambiado es el error de tipeo más
 * común, y enterarse en el formulario es más barato que enterarse cuando la
 * revisión lo rebota.
 *
 * Es lógica pura.
 */

/** Los pesos del módulo 11, uno por cada uno de los diez primeros dígitos. */
const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;

/**
 * El dígito verificador que corresponde a los diez primeros dígitos, o `null`
 * si esa combinación no tiene uno.
 *
 * Cuando la cuenta da 10 no existe verificador posible: AFIP no emite ese
 * número (le cambia el prefijo), así que quien lo escribió se equivocó.
 */
function verificadorDe(diezDigitos: string): number | null {
  let suma = 0;
  for (let i = 0; i < PESOS.length; i++) {
    suma += Number(diezDigitos.charAt(i)) * (PESOS[i] ?? 0);
  }

  const resto = 11 - (suma % 11);
  if (resto === 11) return 0;
  if (resto === 10) return null;
  return resto;
}

/**
 * Deja un CUIT en sus once dígitos, o devuelve `null` si no es válido.
 *
 * Acepta las dos formas en que se lo escribe: «20-12345678-6» y
 * «20123456786». Los guiones sólo pueden ir en su lugar: «2-012345678-6»
 * tiene once dígitos y aun así no es un CUIT bien escrito.
 */
export function normalizarCuit(entrada: string): string | null {
  const texto = entrada.trim();
  if (!/^(\d{11}|\d{2}-\d{8}-\d)$/.test(texto)) return null;

  const digitos = texto.replace(/-/g, "");
  const verificador = verificadorDe(digitos.slice(0, 10));

  return verificador !== null && verificador === Number(digitos.charAt(10))
    ? digitos
    : null;
}

/** «20123456786» → «20-12345678-6», para mostrarlo en el formulario. */
export function formatearCuit(cuit: string): string {
  const digitos = cuit.replace(/\D/g, "");
  if (digitos.length !== 11) return cuit;
  return `${digitos.slice(0, 2)}-${digitos.slice(2, 10)}-${digitos.slice(10)}`;
}
