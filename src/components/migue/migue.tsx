"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { FICHAS_DEL_SITIO } from "@/lib/migue/datos-publicos";
import { APPS, appDeRuta, pantallaDe } from "@/lib/migue/guia";
import { LARGO_MAXIMO_INTERNO, LARGO_MAXIMO_PUBLICO } from "@/lib/migue/limites";
import { ChatMigue, type SugerenciaChat } from "./chat-migue";

/**
 * Migue en todo el sitio. Lo monta el layout raíz, así sigue abierto al
 * cambiar de página. Según dónde está la persona:
 *
 * - **En el sitio** (la portada, beneficios, locales, negocios, ingresar…):
 *   el Migue público, sin sesión, que sabe lo que publica el sitio
 *   (POST /api/migue).
 * - **En una app** (Mis Tucus, Mi local, la administración): el de esa app,
 *   con las preguntas de la pantalla a la vista y su respuesta ya escrita, y
 *   las preguntas libres al servidor con la guía de la app
 *   (POST /api/migue/interno). Al pasar del sitio a una app, o de una app a
 *   otra, la conversación empieza de nuevo.
 *
 * No aparece donde estorba: la cámara para escanear, la espera en la caja, el
 * QR de la caja en pantalla completa y la vista que el comerciante le da
 * vuelta al cliente. Tampoco sale al imprimir.
 */

const SIN_MIGUE = [/^\/mis-tucus\/escanear/, /^\/mis-tucus\/caja\//, /^\/negocios\/panel\/qr/, /^\/demo\//];

function fichaDelSitio(tema: string): string {
  return FICHAS_DEL_SITIO.find((f) => f.tema === tema)?.texto ?? "";
}

/** Las del sitio: dos con la respuesta escrita (no gastan nada) y una que mira los beneficios del día. */
const SUGERENCIAS_DEL_SITIO: readonly SugerenciaChat[] = [
  { pregunta: "¿Qué son los Tucus?", respuesta: fichaDelSitio("Los Tucus") },
  { pregunta: "¿Qué beneficios hay hoy?" },
  { pregunta: "¿Cómo sumo mi comercio?", respuesta: fichaDelSitio("Sumar un comercio") },
];

/** Las barras de abajo de las apps (`data-barra-inferior`): la burbuja y el panel van por encima (burbuja-movible.ts). */
function useAltoBarraInferior(ruta: string) {
  useEffect(() => {
    const raiz = document.documentElement;
    const barra = document.querySelector<HTMLElement>("[data-barra-inferior]");
    if (!barra) {
      raiz.style.removeProperty("--alto-barra-inferior");
      return;
    }
    const medir = () => raiz.style.setProperty("--alto-barra-inferior", `${Math.ceil(barra.getBoundingClientRect().height)}px`);
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(barra);
    window.addEventListener("resize", medir);
    return () => {
      observador.disconnect();
      window.removeEventListener("resize", medir);
      raiz.style.removeProperty("--alto-barra-inferior");
    };
  }, [ruta]);
}

export function Migue() {
  const ruta = usePathname();
  const parametros = useSearchParams();
  const app = appDeRuta(ruta);
  const pantalla = app ? pantallaDe(app, ruta) : null;
  const cuerpoExtra = useMemo(() => (app && pantalla ? { app, pantalla: pantalla.id } : undefined), [app, pantalla]);
  useAltoBarraInferior(ruta);

  if (SIN_MIGUE.some((r) => r.test(ruta)) || parametros.has("cliente")) return null;

  if (!app || !pantalla) {
    return (
      <ChatMigue
        key="sitio"
        endpoint="/api/migue"
        clavePosicion="modo-norte.migue.posicion"
        subtitulo="Asistente del Mercado del Norte"
        bienvenida={
          <p>
            ¡Hola! Soy Migue, el asistente del Mercado del Norte. Te cuento sobre el Mercado, los beneficios de los locales, cómo funcionan los Tucus y cómo sumar tu comercio. ¿En qué te
            ayudo?
          </p>
        }
        sugerencias={SUGERENCIAS_DEL_SITIO}
        maximo={LARGO_MAXIMO_PUBLICO}
      />
    );
  }

  return (
    <ChatMigue
      key={app}
      endpoint="/api/migue/interno"
      clavePosicion={`modo-norte.migue.posicion-${app}`}
      subtitulo={`${APPS[app].nombre} · ${pantalla.nombre}`}
      bienvenida={
        <p>
          ¡Hola! Soy Migue. Estás en <strong className="font-semibold">{pantalla.nombre}</strong>: estas son las dudas más comunes. También podés preguntarme cómo se hace cualquier cosa en
          la app.
        </p>
      }
      sugerencias={pantalla.preguntas}
      sugerenciasSiempre
      maximo={LARGO_MAXIMO_INTERNO}
      cuerpoExtra={cuerpoExtra}
    />
  );
}
