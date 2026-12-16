import { redirect } from "next/navigation";

/**
 * «Sumar visita» era la pantalla de la primera versión de los Tucus, cuando el
 * local escaneaba el «Mi QR» del vecino. Ahora todo se carga desde la caja:
 * quien tenga guardada esta dirección llega ahí.
 */
export default function SumarVisita(): never {
  redirect("/negocios/panel/caja");
}
