import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";

import { BotonImprimir } from "@/components/admin/boton-imprimir";
import { EncabezadoDePagina } from "@/components/admin/piezas";
import { CodigoQr } from "@/components/canje/codigo-qr";
import { Alerta } from "@/components/ui/alerta";
import { RUTA_POSTULACION } from "@/lib/destinos";
import { hayIngresoCidituc } from "@/lib/cidituc";
import { origenPublico } from "@/lib/origen";

export const metadata: Metadata = { title: "QR de alta" };

const PASOS_CON_CIDITUC = [
  {
    titulo: "Escaneá el código",
    texto: "Con la cámara del celular. Te lleva a la página de alta.",
  },
  {
    titulo: "Ingresá con CiDiTuc",
    texto: "Con tu cuenta de Ciudadano Digital. No hace falta crear otra.",
  },
  {
    titulo: "Cargá los datos de tu local",
    texto:
      "La Municipalidad revisa el pedido y, cuando lo aprueba, tu local aparece en el directorio y podés publicar cupones.",
  },
] as const;

/** Mientras CiDiTuc no esté habilitado, el código lleva a la postulación. */
const PASOS_SIN_CUENTA = [
  {
    titulo: "Escaneá el código",
    texto: "Con la cámara del celular. Te lleva al formulario.",
  },
  {
    titulo: "Completá tus datos",
    texto: "Los tuyos y los de tu local. No hace falta tener una cuenta.",
  },
  {
    titulo: "Esperá la respuesta",
    texto:
      "La Municipalidad revisa la postulación y te contesta al WhatsApp que dejaste.",
  },
] as const;

/**
 * El cartel para sumar comercios: un QR hacia la página de alta, para
 * imprimir en A4 y pegar en la administración del Mercado o repartir por los
 * locales.
 *
 * El QR lleva una dirección completa —lo lee la cámara de otro teléfono—, y
 * sale de `origenPublico`, la misma función que arma el QR de los canjes: con
 * `NEXT_PUBLIC_APP_URL` bien puesta, un `Host` inventado no consigue que el
 * cartel apunte a otro sitio. Por eso la dirección también va escrita debajo:
 * quien imprime tiene que poder leer a dónde manda antes de pegarlo en una
 * pared.
 *
 * Al imprimir sale sólo el cartel: el layout esconde el encabezado, las
 * pestañas y el pie, y `.cartel-a4` (globals.css) fija la hoja.
 */
export default async function QrDeAlta() {
  const origen = origenPublico(process.env.NEXT_PUBLIC_APP_URL, await headers());
  const pasos = hayIngresoCidituc() ? PASOS_CON_CIDITUC : PASOS_SIN_CUENTA;
  const destino = origen ? `${origen}${RUTA_POSTULACION}` : null;
  // Un cartel que manda a `localhost` no falla con ningún error: se imprime,
  // se pega y nadie puede entrar.
  const esLocal =
    destino !== null && /\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(destino);

  return (
    <div className="space-y-6">
      <div className="space-y-6 print:hidden">
        <EncabezadoDePagina
          titulo="QR de alta"
          bajada="Un cartel para imprimir en A4. Quien lo escanea llega a la página donde un comercio pide sumarse a MODO NORTE+."
          accion={destino ? <BotonImprimir /> : undefined}
        />

        {!destino && (
          <Alerta tipo="error" titulo="No se pudo armar la dirección del sitio">
            Falta configurar la dirección pública del sitio
            (NEXT_PUBLIC_APP_URL). Sin ella el código no tendría a dónde
            apuntar, así que no se muestra.
          </Alerta>
        )}

        {esLocal && (
          <Alerta tipo="advertencia" titulo="Este código apunta a esta computadora">
            La dirección es de desarrollo ({destino}): sirve para probar, no
            para imprimir. En el sitio publicado apunta al dominio real.
          </Alerta>
        )}
      </div>

      {destino && (
        <article className="cartel-a4 mx-auto flex max-w-[210mm] flex-col items-center rounded-3xl border border-tinta-900/10 bg-white px-6 py-10 text-center sm:px-12 sm:py-14 print:max-w-none print:rounded-none print:border-0 print:p-0">
          <Image
            src="/logo.png"
            alt="Municipalidad de San Miguel de Tucumán"
            width={96}
            height={96}
            className="size-20 sm:size-24"
            priority
          />

          <p className="volanta mt-8 text-municipal-600">
            Mercado del Norte · MODO NORTE+
          </p>
          <h2 className="titulo mt-4 max-w-xl text-4xl leading-tight text-tinta-900 sm:text-5xl">
            Sumá tu local a MODO NORTE+
          </h2>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-slate-700">
            Aparecé en el directorio del Mercado y ofrecé beneficios a los
            vecinos. Es gratis.
          </p>

          <CodigoQr
            contenido={destino}
            alt={`Código QR hacia ${destino}`}
            className="mt-8 size-60 sm:size-72 print:size-[90mm]"
          />
          <p className="mt-3 text-sm break-all text-slate-600">{destino}</p>

          <ol className="mt-10 grid w-full max-w-2xl gap-6 text-left sm:grid-cols-3 print:grid-cols-3">
            {pasos.map((paso, indice) => (
              <li key={paso.titulo}>
                <span
                  aria-hidden="true"
                  className="titulo grid size-9 place-items-center rounded-full bg-acento-400 text-lg text-tinta-950"
                >
                  {indice + 1}
                </span>
                <p className="mt-3 font-semibold text-tinta-900">
                  <span className="sr-only">Paso {indice + 1}: </span>
                  {paso.titulo}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {paso.texto}
                </p>
              </li>
            ))}
          </ol>

          <p className="mt-10 text-sm text-slate-500">
            Municipalidad de San Miguel de Tucumán
          </p>
        </article>
      )}
    </div>
  );
}
