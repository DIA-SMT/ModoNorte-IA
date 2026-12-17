import { tucusQueFaltan } from "@/lib/canjes";

/**
 * La etiqueta de un cupón con precio en la billetera: si le alcanza, en verde;
 * si no, cuántos le faltan. `undefined` en los de regalo.
 */
export function etiquetaDePrecio(
  precio: number | null,
  saldo: number,
): { texto: string; tono: "azul" | "verde" | "gris" } | undefined {
  if (!precio) return undefined;
  const faltan = tucusQueFaltan(precio, saldo);
  const cuesta = `${precio.toLocaleString("es-AR")} Tucus`;
  return faltan === 0
    ? { texto: `Canjealo con ${cuesta}`, tono: "verde" }
    : { texto: `${cuesta} · te faltan ${faltan.toLocaleString("es-AR")}`, tono: "gris" };
}
