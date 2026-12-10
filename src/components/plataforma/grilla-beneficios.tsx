import type { CSSProperties } from "react";

import { TarjetaCupon } from "@/components/plataforma/tarjeta-cupon";
import type { ComercioEnTarjeta, CuponPublico } from "@/lib/consultas-publicas";

/** Hasta qué tarjeta se escalona la entrada. Más allá entran todas juntas:
 *  la número doce no tiene por qué esperar casi un segundo. */
const TOPE_DE_ESCALON = 8;

/**
 * La entrada escalonada de una grilla: cada tarjeta sube un instante después
 * que la anterior.
 *
 * Es una animación de CSS (`entrar`, en globals.css) y no un `Revelar`: no
 * espera a JavaScript, así que la grilla se ve aunque el script no cargue, y
 * con «reducir movimiento» activado dura nada.
 */
export function estiloDeEntrada(indice: number): CSSProperties {
  const demora = Math.min(indice, TOPE_DE_ESCALON) * 70;
  return { animation: `entrar 0.9s var(--ease-salida) ${demora}ms both` };
}

/**
 * Grilla de cupones. Antes filtraba en el navegador una lista de ejemplo;
 * ahora dibuja lo que la página trajo de la base, ya filtrado y paginado.
 *
 * `clave` identifica el filtro con que se armó la lista: al cambiar, React
 * monta la grilla de nuevo y las tarjetas vuelven a entrar, como hacía la
 * versión anterior al tocar un rubro.
 *
 * `comercio` es el local de todos los cupones, cuando son de uno solo (la
 * página del local): en ese caso la tarjeta no lo repite.
 */
export function GrillaBeneficios({
  cupones,
  ahora,
  clave,
}: {
  cupones: Array<CuponPublico & { comercio?: ComercioEnTarjeta }>;
  ahora: Date;
  clave?: string;
}) {
  return (
    <ul key={clave} className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cupones.map((cupon, i) => (
        <li key={cupon.id} style={estiloDeEntrada(i)}>
          <TarjetaCupon cupon={cupon} comercio={cupon.comercio} ahora={ahora} />
        </li>
      ))}
    </ul>
  );
}
