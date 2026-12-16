import { redirect } from "next/navigation";

import { EscanearSegunPantalla } from "@/components/tucus/app/escanear-segun-pantalla";
import { TucusEnElCelular } from "@/components/tucus/app/tucus-en-el-celular";
import { EncabezadoDePantalla } from "@/components/tucus/billetera";
import { destinoSegunRol } from "@/lib/destinos";
import { requerirSesion } from "@/lib/session";

export const metadata = { title: "Escanear" };

export const dynamic = "force-dynamic";

/**
 * La cámara de la app, para escanear el QR de la caja de un local. En la
 * computadora primero sugiere hacerlo desde el celular.
 */
export default async function Escanear() {
  const sesion = await requerirSesion();
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));
  return (
    <EscanearSegunPantalla
      enLaComputadora={
        <>
          <EncabezadoDePantalla titulo="Escanear el QR de la caja" />
          <p className="max-w-xl leading-relaxed text-slate-600">
            El QR está en el mostrador de cada local. Lo escaneás con el celular cuando
            pagás, y el vendedor te carga los Tucus.
          </p>
          <TucusEnElCelular />
        </>
      }
    />
  );
}
