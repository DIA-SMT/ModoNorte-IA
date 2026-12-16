import { headers } from "next/headers";

import { CodigoQr } from "@/components/canje/codigo-qr";
import { origenPublico } from "@/lib/origen";

/**
 * Sólo en la computadora: un QR para abrir Tucus en el celular, que es donde
 * se usa (para escanear en la caja hace falta tenerlo en la mano). Del otro
 * lado, entrando con la misma cuenta, se instala como app.
 */
export async function TucusEnElCelular() {
  const origen = origenPublico(process.env.NEXT_PUBLIC_APP_URL, await headers());

  return (
    <section className="hidden items-center gap-5 rounded-[22px] bg-white p-5 lg:flex">
      {origen && (
        <CodigoQr
          contenido={`${origen}/mis-tucus`}
          alt="Código QR para abrir Tucus en el celular"
          className="size-28 shrink-0 rounded-xl"
        />
      )}
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-[#102641]">Llevá Tucus en tu celular</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">
          {origen
            ? "Escaneá este QR con la cámara, entrá con tu cuenta y tocá «Instalar»: la tenés a mano para escanear en la caja."
            : "Abrí esta misma página en tu celular, entrá con tu cuenta y tocá «Instalar»."}
        </p>
      </div>
    </section>
  );
}
