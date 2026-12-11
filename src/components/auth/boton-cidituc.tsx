import { IconoEnlaceExterno } from "@/components/ui/iconos";

/**
 * Entrada por CiDiTuc, la identidad digital del municipio.
 *
 * Es un enlace y no un botón de formulario: la ruta `/auth/cidituc/ingresar`
 * planta la cookie del `state` y redirige al login de Ciudad Digital. Es un
 * `<a>` común y no un `<Link>` a propósito: `Link` precargaría la ruta, y esa
 * ruta escribe cookies y redirige a otro sitio.
 *
 * Para los vecinos es la única puerta: nunca tuvieron contraseña acá. El
 * correo y la contraseña quedan para la administración y para los comercios a
 * los que la Municipalidad les creó una cuenta.
 *
 * Siempre va grande: en la pantalla de ingreso es lo que más se tiene que ver.
 */
export function BotonCidituc({
  /** A dónde volver después de entrar. Se valida en el servidor, no acá. */
  volverA = "",
}: {
  volverA?: string;
}) {
  const destino = volverA
    ? `/auth/cidituc/ingresar?${new URLSearchParams({ volverA })}`
    : "/auth/cidituc/ingresar";

  return (
    <div>
      <a
        href={destino}
        className="inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-municipal-500 px-8 text-base font-semibold text-white transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5 hover:bg-municipal-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento-500"
      >
        <IconoEnlaceExterno className="size-5" />
        Ingresar con CiDiTuc
      </a>

      <p className="mt-3.5 text-sm leading-relaxed text-slate-600">
        Con tu CUIL y la clave de Ciudadano Digital de San Miguel de Tucumán.
      </p>
    </div>
  );
}
