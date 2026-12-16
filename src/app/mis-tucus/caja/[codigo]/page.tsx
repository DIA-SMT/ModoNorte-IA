import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { EncabezadoDePantalla } from "@/components/tucus/billetera";
import { LlegadaACaja } from "@/components/tucus/llegada-a-caja";
import { destinoSegunRol } from "@/lib/destinos";
import { requerirSesion } from "@/lib/session";

/*
  Se llega escaneando el QR de la caja de un local, con la cámara de la app o
  con la del celular. La dirección lleva el código de la caja: no se indexa y
  no se le pasa a otro sitio.
*/
export const metadata: Metadata = {
  title: "En la caja",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

/**
 * Después de escanear el QR fijo de una caja. Sin sesión, el middleware manda
 * a entrar y vuelve acá. El aviso a la caja y la espera los hace
 * `LlegadaACaja`, en el navegador.
 */
export default async function EnLaCaja({ params }: { params: Promise<{ codigo: string }> }) {
  const [sesion, { codigo }] = await Promise.all([requerirSesion(), params]);
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  return (
    <>
      <EncabezadoDePantalla titulo="En la caja" />
      <div className="px-5 pt-2 lg:max-w-lg lg:px-0">
        <LlegadaACaja codigo={codigo.slice(0, 64)} />
      </div>
    </>
  );
}
