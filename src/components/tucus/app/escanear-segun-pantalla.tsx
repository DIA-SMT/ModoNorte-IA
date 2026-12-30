"use client";

import { useEffect, useState, type ReactNode } from "react";

import { EscanerQr } from "@/components/tucus/app/escaner-qr";

/*
  En el celular, «Escanear» abre la cámara de una. En la computadora no: ahí
  lo natural es escanear con el celular, así que primero se muestra eso
  (`enLaComputadora`), con la opción de usar igual la cámara de la
  computadora. Hasta saber el ancho de la pantalla no se pide la cámara.
*/

const COMPUTADORA = "(min-width: 1024px)";

export function EscanearSegunPantalla({ enLaComputadora }: { enLaComputadora: ReactNode }) {
  const [pantalla, setPantalla] = useState<"sin-saber" | "celular" | "computadora">("sin-saber");
  const [conCamara, setConCamara] = useState(false);

  useEffect(() => {
    setPantalla(window.matchMedia(COMPUTADORA).matches ? "computadora" : "celular");
  }, []);

  if (pantalla === "sin-saber") return null;
  if (pantalla === "celular" || conCamara) return <EscanerQr />;

  return (
    <div className="max-w-2xl space-y-6">
      {enLaComputadora}
      <button
        type="button"
        onClick={() => setConCamara(true)}
        className="h-12 rounded-2xl bg-white px-4 font-semibold text-[#145ACB] transition-colors hover:bg-[#145ACB]/5"
      >
        Usar la cámara de esta computadora
      </button>
    </div>
  );
}
