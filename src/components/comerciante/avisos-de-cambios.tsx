import type { SeccionDeFicha } from "@prisma/client";

import { Alerta } from "@/components/ui/alerta";
import type { CambioNoPublicado } from "@/lib/revision-datos";
import { ETIQUETA_DE_SECCION } from "@/lib/revision-reglas";

/**
 * En qué quedaron los cambios de la ficha: lo que espera la revisión y lo que
 * no se publicó, con el motivo. No dice quién lo revisó: si fue una persona o
 * Migue es asunto de la Municipalidad.
 */
export function AvisosDeCambios({
  esperando,
  noPublicados,
}: {
  esperando: readonly SeccionDeFicha[];
  noPublicados: readonly CambioNoPublicado[];
}) {
  if (esperando.length === 0 && noPublicados.length === 0) return null;

  return (
    <div className="space-y-3">
      {esperando.length > 0 && (
        <Alerta tipo="info" titulo="Tenés cambios en revisión">
          {esperando.map((seccion) => ETIQUETA_DE_SECCION[seccion]).join(" · ")}
          . Los vecinos siguen viendo lo que ya estaba publicado. Si los volvés
          a cambiar, se revisa lo último que mandes.
        </Alerta>
      )}
      {noPublicados.map((cambio) => (
        <Alerta
          key={cambio.id}
          tipo="advertencia"
          titulo={
            cambio.estado === "BAJADO"
              ? `Sacamos un cambio: ${ETIQUETA_DE_SECCION[cambio.seccion]}`
              : `No publicamos un cambio: ${ETIQUETA_DE_SECCION[cambio.seccion]}`
          }
        >
          <p className="whitespace-pre-line">{cambio.motivo}</p>
          <p className="mt-1">
            Se sigue viendo lo anterior. Podés corregirlo y mandarlo de nuevo.
          </p>
        </Alerta>
      ))}
    </div>
  );
}
