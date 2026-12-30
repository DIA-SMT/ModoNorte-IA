import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";

import { CodigoQr } from "@/components/canje/codigo-qr";
import { Aviso, BOTON_PRINCIPAL } from "@/components/comerciante/mostrador";
import { FOTO_DEL_MERCADO, FotoDeFondo } from "@/components/tucus/app/escena";
import { EncabezadoDePantalla } from "@/components/tucus/billetera";
import { cn } from "@/lib/cn";
import { urlPublica } from "@/lib/media";
import { origenPublico } from "@/lib/origen";
import { contextoDelPanel } from "@/lib/panel";
import { formatearTucus, textoDeRegla } from "@/lib/tucus";
import { codigoDeCajaDelComercio, reglaVigente } from "@/lib/tucus-datos";

export const metadata: Metadata = {
  title: "QR de la caja",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * El QR de la caja en la pantalla del celular o de la computadora del local.
 *
 * Es el mismo del cartel impreso («Regla y QR»): sirve cuando el cartel no
 * está a mano o el cliente no lo encuentra. El cliente lo escanea con su
 * celular y aparece en «En caja ahora».
 */
export default async function QrDeLaCaja() {
  const [{ comercio }, cabeceras] = await Promise.all([contextoDelPanel(), headers()]);

  if (comercio.estado !== "APROBADO") {
    return (
      <>
        <EncabezadoDePantalla titulo="QR de la caja" volverA="/negocios/panel/caja" />
        <div className="px-4 lg:px-0">
          <Aviso tono="advertencia" titulo="Tu local todavía no carga Tucus">
            El QR de la caja aparece cuando la Municipalidad aprueba el alta.
          </Aviso>
        </div>
      </>
    );
  }

  const [codigo, regla] = await Promise.all([
    codigoDeCajaDelComercio(comercio.id),
    reglaVigente(comercio.id),
  ]);
  const origen = origenPublico(process.env.NEXT_PUBLIC_APP_URL, cabeceras);
  const destino = origen ? `${origen}/mis-tucus/caja/${codigo}` : null;

  return (
    // Sin la barra de abajo en esta pantalla: la foto baja hasta el borde,
    // sobre el espacio que el marco le guarda a la barra.
    <div className="relative isolate -mb-[calc(8rem+env(safe-area-inset-bottom))] flex min-h-dvh flex-col overflow-hidden bg-[#0D3F94] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-white lg:mb-0 lg:min-h-0 lg:rounded-[32px] lg:pt-0 lg:pb-10">
      <FotoDeFondo foto={urlPublica(comercio.imagenPortada) ?? FOTO_DEL_MERCADO} color="#0D3F94" parejo />
      <EncabezadoDePantalla titulo="" volverA="/negocios/panel/caja" oscuro />
      <div className="flex flex-1 flex-col items-center px-6 pb-8 text-center">
        <p className="text-sm font-semibold text-white/90">{comercio.nombre}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Escaneá para sumar Tucus</h1>
        <p className="mt-2 text-white/90">
          {textoDeRegla(regla)} de compra
          {regla.tucusPorVisita > 0 && ` · ${formatearTucus(regla.tucusPorVisita)} por visita`}
        </p>

        {/* El vidrio es el marco: el QR va sobre blanco pleno, para que se lea. */}
        <div className="vidrio-noche mt-8 rounded-[32px] p-4">
        <div className="rounded-2xl bg-white p-4">
          {destino ? (
            <CodigoQr
              contenido={destino}
              alt={`Código QR de la caja de ${comercio.nombre}`}
              className="size-64 sm:size-72"
            />
          ) : (
            <p className="max-w-60 p-6 text-sm text-slate-600">
              No pudimos armar el QR desde esta dirección. Usá el cartel impreso de «Regla y QR».
            </p>
          )}
        </div>
        </div>

        <p className="mt-6 max-w-xs leading-relaxed text-white/90">
          El cliente lo escanea con la cámara de su celular y te aparece en la caja en unos segundos.
        </p>

        <div className="mt-auto w-full max-w-sm pt-8">
          <Link
            href="/negocios/panel/caja"
            className={cn(BOTON_PRINCIPAL, "bg-white text-[#145ACB] hover:bg-white/90")}
          >
            Ver quién está en caja
          </Link>
        </div>
      </div>
    </div>
  );
}
