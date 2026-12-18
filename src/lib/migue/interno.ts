import { atajoDeCharla, responderSinModelo, type Ficha } from "./buscador";
import { interpretarRespuesta } from "./enlaces";
import { APPS, enlacesDeLaApp, guiaDeLaApp, PANTALLAS, type AppMigue, type PantallaMigue } from "./guia";
import { MENSAJE_DATO_PERSONAL_INTERNO, tieneDatoPersonal, type Turno } from "./limites";
import { armarMensajes, pedirAlModelo, type ConexionModelo } from "./openrouter";
import { INSTRUCCIONES_INTERNO } from "./prompts/interno";
import type { RespuestaMigue } from "./respuesta";
import type { ResultadoConsulta } from "./registro";
import { contarConsulta, type DependenciasTope } from "./tope";

/**
 * Una pregunta a Migue dentro de una app, con sesión (estándar DIA, 05-migue).
 * Explica la app; no consulta datos.
 *
 * Las preguntas de cada pantalla no llegan acá: se contestan en el navegador
 * con su respuesta escrita (src/lib/migue/guia.ts). Llegan las libres:
 *
 * 1. Con DNI, CUIL, CUIT, teléfono o correo, se rechaza (no viaja ni se guarda).
 * 2. Atajos de charla en el primer mensaje.
 * 3. El modelo, con la guía de la app y la pantalla, dentro del tope de la
 *    cuenta y del global.
 * 4. Sin modelo (sin clave, falló o se pasó el tope): el buscador sobre la
 *    misma guía.
 *
 * Al modelo no le llega quién es la persona: solo la app, para quién es y la
 * pantalla (estándar DIA, 05-migue §4: «no se le pasa el nombre»).
 */

export const MAXIMO_TOKENS_INTERNO = 500;

export interface DependenciasMigueInterno {
  conexion: ConexionModelo;
  tope: DependenciasTope | null;
}

export interface PedidoInterno {
  pregunta: string;
  historial: Turno[];
  app: AppMigue;
  pantalla: PantallaMigue;
}

const PARA_QUIEN: Record<AppMigue, string> = {
  tucus: "un vecino o vecina que junta y usa Tucus",
  local: "un comerciante del Mercado que atiende su local",
  admin: "una persona del personal de la Municipalidad que administra el programa",
};

/** El contexto de la conversación, sin nada que identifique a la persona. */
export function contextoInterno(app: AppMigue, pantalla: PantallaMigue): string {
  return `Estás en la app «${APPS[app].nombre}», para ${PARA_QUIEN[app]}. La persona está en la pantalla «${pantalla.nombre}».\n\n${guiaDeLaApp(app)}`;
}

/** Las fichas del buscador: cada pregunta escrita de la app, y lo que es cada pantalla. */
export function fichasDeLaApp(app: AppMigue): Ficha[] {
  const enlaces = enlacesDeLaApp(app);
  const fichas: Ficha[] = [];
  for (const p of PANTALLAS.filter((x) => x.app === app)) {
    const href = [...enlaces.keys()].find((h) => p.ruta.test(h));
    const enlace = href ? { href, etiqueta: enlaces.get(href) ?? p.nombre } : undefined;
    for (const q of p.preguntas) fichas.push({ titulo: q.pregunta, texto: q.respuesta, enlace });
    fichas.push({ titulo: p.nombre, texto: p.queEs, enlace });
  }
  return fichas;
}

export function presentacionInterna(app: AppMigue, pantalla: PantallaMigue): string {
  return `¡Hola! Soy Migue. Estás en «${pantalla.nombre}» de ${APPS[app].nombre}. Preguntame cómo se hace algo en la app y te explico.`;
}

export async function responderInterno(
  deps: DependenciasMigueInterno,
  usuarioId: string,
  pedido: PedidoInterno,
): Promise<RespuestaMigue> {
  const base = { modelo: null, tokensEntrada: null, tokensSalida: null };
  const { app, pantalla } = pedido;
  if (tieneDatoPersonal(pedido.pregunta)) {
    return { respuesta: MENSAJE_DATO_PERSONAL_INTERNO, enlaces: [], resultado: "rechazada", resuelta: false, ...base };
  }

  const charla = atajoDeCharla(pedido.pregunta, pedido.historial.length === 0, presentacionInterna(app, pantalla));
  if (charla) return { respuesta: charla.texto, enlaces: charla.enlaces, resultado: "respondida", resuelta: true, ...base };

  const enlaces = enlacesDeLaApp(app);
  let resultado: ResultadoConsulta = "fallback";
  if (deps.conexion.clave && deps.tope) {
    const tope = await contarConsulta(deps.tope, { tipo: "usuario", id: usuarioId });
    if (!tope.permitido) {
      resultado = "tope";
    } else {
      const r = await pedirAlModelo(deps.conexion, {
        mensajes: armarMensajes([INSTRUCCIONES_INTERNO, contextoInterno(app, pantalla)], pedido.historial, pedido.pregunta),
        maxTokens: MAXIMO_TOKENS_INTERNO,
      });
      if (r?.contenido) {
        const interpretada = interpretarRespuesta(r.contenido, (href) => enlaces.get(href) ?? null);
        if (interpretada.texto) {
          return {
            respuesta: interpretada.texto,
            enlaces: interpretada.enlaces,
            resultado: interpretada.sinRespuesta ? "sin_respuesta" : "respondida",
            resuelta: !interpretada.sinRespuesta,
            modelo: r.modelo,
            tokensEntrada: r.tokensEntrada,
            tokensSalida: r.tokensSalida,
          };
        }
      }
    }
  }

  const b = responderSinModelo(pedido.pregunta, fichasDeLaApp(app), {
    texto: "Eso no lo tengo. Si es sobre cómo usar la app, probá contármelo con otras palabras, o consultalo con la Dirección de Inteligencia Artificial de la Municipalidad.",
    enlaces: [],
    resuelta: false,
  });
  return { respuesta: b.texto, enlaces: b.enlaces, resultado, resuelta: b.resuelta, ...base };
}
