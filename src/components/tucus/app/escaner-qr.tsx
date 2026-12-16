"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { codigoDeCaja } from "@/lib/tucus-qr";

/*
  La cámara de la app, para leer el QR fijo de la caja de un local.

  Lee con `BarcodeDetector` donde el navegador lo trae (Chrome en Android) y
  con jsQR donde no (Safari en iPhone), que se baja sólo si hace falta. De lo
  que lee sólo acepta una dirección de caja de Tucus (`/mis-tucus/caja/…`) y
  va a esa caja en este mismo sitio: un QR cualquiera no lleva a ningún lado.

  La cámara se apaga al salir de la pantalla. Si no hay permiso o no hay
  cámara, queda la otra forma: la cámara del celular también abre el QR.
*/

const CADA_CUANTO = 250;

type Estado =
  | { tipo: "pidiendo" }
  | { tipo: "mirando" }
  | { tipo: "otro-qr" }
  | { tipo: "sin-camara"; motivo: "permiso" | "no-hay" | "otro" };

interface Detector {
  detect: (fuente: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
}

async function crearLector(): Promise<(video: HTMLVideoElement, lienzo: HTMLCanvasElement) => Promise<string | null>> {
  const Nativo = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  if (Nativo) {
    const formatos = (await Nativo.getSupportedFormats?.()) ?? ["qr_code"];
    if (formatos.includes("qr_code")) {
      const detector = new Nativo({ formats: ["qr_code"] });
      return async (video) => {
        const hallados = await detector.detect(video);
        return hallados[0]?.rawValue ?? null;
      };
    }
  }
  const { default: jsQR } = await import("jsqr");
  return async (video, lienzo) => {
    const ancho = video.videoWidth;
    const alto = video.videoHeight;
    if (!ancho || !alto) return null;
    const escala = Math.min(1, 640 / Math.max(ancho, alto));
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(alto * escala);
    const contexto = lienzo.getContext("2d", { willReadFrequently: true });
    if (!contexto) return null;
    contexto.drawImage(video, 0, 0, lienzo.width, lienzo.height);
    const imagen = contexto.getImageData(0, 0, lienzo.width, lienzo.height);
    return jsQR(imagen.data, imagen.width, imagen.height, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

export function EscanerQr() {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [estado, setEstado] = useState<Estado>({ tipo: "pidiendo" });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let flujo: MediaStream | null = null;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    let vivo = true;

    async function empezar() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setEstado({ tipo: "sin-camara", motivo: "no-hay" });
        return;
      }
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch (error) {
        const nombre = error instanceof DOMException ? error.name : "";
        setEstado({
          tipo: "sin-camara",
          motivo: nombre === "NotAllowedError" ? "permiso" : nombre === "NotFoundError" ? "no-hay" : "otro",
        });
        return;
      }
      if (!vivo || !video.current) {
        flujo.getTracks().forEach((pista) => pista.stop());
        return;
      }
      video.current.srcObject = flujo;
      await video.current.play().catch(() => undefined);
      setEstado({ tipo: "mirando" });

      const leer = await crearLector();
      const mirar = async () => {
        if (!vivo || !video.current || !lienzo.current) return;
        try {
          const leido = await leer(video.current, lienzo.current);
          if (leido) {
            const codigo = codigoDeCaja(leido);
            if (codigo) {
              vivo = false;
              flujo?.getTracks().forEach((pista) => pista.stop());
              navigator.vibrate?.(60);
              router.replace(`/mis-tucus/caja/${codigo}`);
              return;
            }
            setEstado({ tipo: "otro-qr" });
          }
        } catch {
          // Un cuadro que no se pudo leer: se prueba con el siguiente.
        }
        reloj = setTimeout(mirar, CADA_CUANTO);
      };
      void mirar();
    }

    void empezar();
    return () => {
      vivo = false;
      clearTimeout(reloj);
      flujo?.getTracks().forEach((pista) => pista.stop());
    };
  }, [router, intento]);

  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-md flex-col bg-[#081325] text-white lg:max-w-none">
      <header className="relative z-10 flex items-center gap-2 px-3 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
        <Link
          href="/mis-tucus"
          aria-label="Cerrar la cámara"
          className="grid size-11 place-items-center rounded-full hover:bg-white/15"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" className="size-6">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </Link>
        <h1 className="text-lg font-semibold">Escaneá el QR de la caja</h1>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <video
          ref={video}
          muted
          playsInline
          className="absolute inset-0 size-full object-cover"
          aria-label="Lo que ve la cámara"
        />
        <canvas ref={lienzo} className="hidden" />

        {estado.tipo !== "sin-camara" && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="relative size-64 rounded-[28px] shadow-[0_0_0_100vmax_rgb(8_19_37/0.55)]">
              <span className="absolute -top-0.5 -left-0.5 size-12 rounded-tl-[28px] border-t-4 border-l-4 border-white" />
              <span className="absolute -top-0.5 -right-0.5 size-12 rounded-tr-[28px] border-t-4 border-r-4 border-white" />
              <span className="absolute -bottom-0.5 -left-0.5 size-12 rounded-bl-[28px] border-b-4 border-l-4 border-white" />
              <span className="absolute -right-0.5 -bottom-0.5 size-12 rounded-br-[28px] border-r-4 border-b-4 border-white" />
              {estado.tipo === "mirando" && (
                <span className="absolute inset-x-6 top-1/2 h-0.5 animate-pulse rounded-full bg-[#5EEAD4]" />
              )}
            </div>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]" role="status" aria-live="polite">
          {estado.tipo === "pidiendo" && (
            <p className="text-center text-sm text-white/85">Abriendo la cámara…</p>
          )}
          {estado.tipo === "mirando" && (
            <p className="text-center text-sm leading-relaxed text-white/85">
              Apuntá al QR que está en el mostrador del local. El vendedor te carga los Tucus.
            </p>
          )}
          {estado.tipo === "otro-qr" && (
            <p className="rounded-2xl bg-white px-4 py-3 text-center text-sm font-medium text-[#102641]">
              Ese QR no es de una caja de Tucus. Buscá el cartel «Sumá Tucus» del local.
            </p>
          )}
          {estado.tipo === "sin-camara" && (
            <div className="rounded-[22px] bg-white p-5 text-[#102641]">
              <p className="text-lg font-bold">
                {estado.motivo === "permiso" ? "La app no tiene permiso para la cámara" : "No pudimos abrir la cámara"}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {estado.motivo === "permiso"
                  ? "Dalo desde el candado de la barra de direcciones o en los ajustes del navegador, y probá de nuevo. "
                  : ""}
                También podés escanear el QR con la cámara del celular: te trae directo acá.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEstado({ tipo: "pidiendo" });
                  setIntento((n) => n + 1);
                }}
                className="mt-4 h-12 w-full rounded-2xl bg-[#145ACB] font-semibold text-white"
              >
                Probar de nuevo
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
