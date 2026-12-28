import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { ENLACE, MarcaDeEjemplo } from "@/components/admin/piezas";
import { cn } from "@/lib/cn";
import { PLANTAS, RUBROS } from "@/lib/etiquetas";
import { fechaYHora } from "@/lib/fechas";
import { urlPublica } from "@/lib/media";
import type { CambioEnBandeja } from "@/lib/revision-datos";
import {
  ETIQUETA_DE_CAMPO,
  ETIQUETA_DE_SECCION,
  type CampoPublico,
  type DatosDeCambio,
} from "@/lib/revision-reglas";
import { formatearWhatsapp } from "@/lib/whatsapp";

/** El valor de un campo, como se lee en el sitio. */
function Valor({
  campo,
  datos,
  nombre,
}: {
  campo: CampoPublico;
  datos: DatosDeCambio;
  nombre: string;
}) {
  const valor = datos[campo];
  if (!valor) return <span className="text-slate-400">Sin cargar</span>;

  if (campo === "logo" || campo === "imagenPortada") {
    const url = urlPublica(valor);
    return url ? (
      <Image
        src={url}
        alt={`${ETIQUETA_DE_CAMPO[campo]} de ${nombre}`}
        width={campo === "logo" ? 160 : 480}
        height={campo === "logo" ? 160 : 270}
        className={cn(
          "rounded-xl border border-tinta-900/10 object-cover",
          campo === "logo" ? "size-32" : "aspect-video w-full max-w-sm",
        )}
      />
    ) : null;
  }
  if (campo === "rubro") return <>{RUBROS[valor as keyof typeof RUBROS]}</>;
  if (campo === "planta") return <>{PLANTAS[valor as keyof typeof PLANTAS]}</>;
  if (campo === "whatsapp") return <>{formatearWhatsapp(valor)}</>;
  if (campo === "instagram") return <>@{valor}</>;
  return <span className="whitespace-pre-line">{valor}</span>;
}

/**
 * Un cambio de ficha: de qué local es, qué cambió —antes y ahora, lado a lado—
 * y lo que se puede hacer (`children`).
 */
export function CambioDeFicha({
  cambio,
  rotulos,
  nota,
  ahora,
  children,
}: {
  cambio: CambioEnBandeja;
  /** Cómo se llaman las dos columnas en esta pantalla. */
  rotulos: { antes: string; nuevo: string };
  nota?: ReactNode;
  ahora: Date;
  children?: ReactNode;
}) {
  const { comercio } = cambio;
  const campos = Object.keys(cambio.nuevo) as CampoPublico[];

  return (
    <article className="rounded-3xl border border-tinta-900/10 bg-white p-5 sm:p-7">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="titulo min-w-0 text-xl break-words text-tinta-900">
          {ETIQUETA_DE_SECCION[cambio.seccion]}
        </h2>
        {comercio.esEjemplo && <MarcaDeEjemplo />}
      </div>
      <p className="mt-1 text-sm text-slate-500">
        <Link href={`/admin/comercios/${comercio.id}`} className={ENLACE}>
          {comercio.nombre}
        </Link>{" "}
        · {fechaYHora(cambio.revisadoEn ?? cambio.enviadoEn, ahora)}
      </p>
      {nota && <div className="mt-4">{nota}</div>}

      <dl className="mt-5 space-y-5">
        {campos.map((campo) => (
          <div key={campo}>
            <dt className="text-sm font-semibold text-tinta-900">
              {ETIQUETA_DE_CAMPO[campo]}
            </dt>
            <dd className="mt-2 grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 rounded-2xl bg-slate-50 p-4 text-slate-600">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  {rotulos.antes}
                </p>
                <div className="mt-1.5 break-words">
                  <Valor
                    campo={campo}
                    datos={cambio.antes}
                    nombre={comercio.nombre}
                  />
                </div>
              </div>
              <div className="min-w-0 rounded-2xl bg-municipal-50 p-4 text-tinta-900">
                <p className="text-xs font-semibold tracking-wide text-municipal-700 uppercase">
                  {rotulos.nuevo}
                </p>
                <div className="mt-1.5 break-words">
                  <Valor
                    campo={campo}
                    datos={cambio.nuevo}
                    nombre={comercio.nombre}
                  />
                </div>
              </div>
            </dd>
          </div>
        ))}
      </dl>

      {children && (
        <div className="mt-6 flex flex-wrap items-start gap-3 border-t border-tinta-900/10 pt-5">
          {children}
        </div>
      )}
    </article>
  );
}
