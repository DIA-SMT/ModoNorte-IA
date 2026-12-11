import { BotonLink } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoTienda } from "@/components/ui/iconos";

/** Un id que no es de ningún comercio: se dice dentro del panel, con sus
 *  pestañas, y no con el «no encontrado» general del sitio. */
export default function ComercioNoEncontrado() {
  return (
    <EstadoVacio
      icono={IconoTienda}
      titulo="No encontramos ese comercio"
      descripcion="Puede que el enlace esté incompleto o que la cuenta se haya dado de baja."
      accion={
        <BotonLink href="/admin/comercios" variante="contorno">
          Ver todos los comercios
        </BotonLink>
      }
    />
  );
}
