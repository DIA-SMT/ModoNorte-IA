import Link from "next/link";

import { cn } from "@/lib/cn";
import { RUTA_POSTULACION } from "@/lib/destinos";

/**
 * La invitación a sumar un local, arriba del directorio.
 *
 * El enlace es el mismo para todos: la página de la postulación decide a dónde
 * va cada quien según si ya tiene cuenta.
 */
export function InvitacionAPostularse({ className }: { className?: string }) {
  return (
    <aside
      aria-labelledby="titulo-postularse"
      className={cn(
        "trama-deco flex flex-wrap items-center justify-between gap-x-10 gap-y-6 overflow-hidden rounded-3xl bg-tinta-950 p-7 text-white sm:p-9",
        className,
      )}
    >
      <div className="max-w-xl min-w-0">
        <h2 id="titulo-postularse" className="titulo text-2xl sm:text-3xl">
          ¿Querés que tu local esté acá?
        </h2>
        <p className="mt-2 leading-relaxed text-white/70">
          Postulate con un formulario corto. Es gratis y no hace falta tener una
          cuenta.
        </p>
      </div>
      <Link
        href={RUTA_POSTULACION}
        prefetch={false}
        className="shrink-0 rounded-full bg-acento-400 px-7 py-3.5 text-sm font-semibold text-tinta-950 transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5 hover:bg-acento-300 focus-visible:outline-white"
      >
        Postular mi local
      </Link>
    </aside>
  );
}
