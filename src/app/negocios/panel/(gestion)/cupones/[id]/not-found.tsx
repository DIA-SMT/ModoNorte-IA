import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoEtiqueta } from "@/components/ui/iconos";

/**
 * Lo que ve quien abre un cupón que no es de su local, o que no existe. Las
 * dos cosas se muestran igual a propósito: así probar direcciones no sirve
 * para averiguar qué cupones hay.
 */
export default function CuponNoEncontrado() {
  return (
    <div className="px-5 pt-[max(1.5rem,env(safe-area-inset-top))] lg:px-0 lg:pt-0">
    <EstadoVacio
      icono={IconoEtiqueta}
      titulo="No encontramos ese cupón"
      descripcion="Puede que lo hayas borrado, o que la dirección esté mal escrita."
      accion={
        <BotonLink href="/negocios/panel/cupones" variante="contorno">
          Ver mis cupones
        </BotonLink>
      }
    />
    </div>
  );
}
