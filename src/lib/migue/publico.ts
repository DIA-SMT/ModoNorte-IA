import { atajoDeCharla, responderSinModelo, type Ficha } from "./buscador";
import { datosEnTexto, FICHAS_DEL_SITIO, PAGINAS_PARA_MIGUE, rutasDeLocales, type DatosPublicosMigue } from "./datos-publicos";
import { interpretarRespuesta } from "./enlaces";
import { MENSAJE_DATO_PERSONAL_PUBLICO, tieneDatoPersonal, type Turno } from "./limites";
import { armarMensajes, pedirAlModelo, type ConexionModelo } from "./openrouter";
import { INSTRUCCIONES_PUBLICO } from "./prompts/publico";
import type { RespuestaMigue } from "./respuesta";
import type { ResultadoConsulta } from "./registro";
import { contarConsulta, type DependenciasTope } from "./tope";

/**
 * Una pregunta a Migue en el sitio, de punta a punta (estándar DIA, 05-migue).
 * Abierto, sin sesión. En este orden:
 *
 * 1. **Rechazo**: con DNI, CUIL, teléfono o correo, la pregunta no viaja ni se
 *    guarda.
 * 2. **Atajos** de charla en el primer mensaje (hola, gracias): gratis.
 * 3. **El modelo**, con lo que publica el sitio dentro de <datos>, dentro del
 *    tope por IP y del global.
 * 4. **El buscador** por palabras sobre las mismas fichas, si no hay clave, si
 *    el modelo falla o si se pasó el tope.
 *
 * No ve cuentas ni datos de nadie: no tiene con qué.
 */

export const MAXIMO_TOKENS_PUBLICO = 400;

export const PRESENTACION_PUBLICA =
  "¡Hola! Soy Migue, el asistente del Mercado del Norte. Te cuento sobre el Mercado, los beneficios de los locales, cómo funcionan los Tucus y cómo sumar tu comercio. ¿En qué te ayudo?";

export interface DependenciasMiguePublico {
  conexion: ConexionModelo;
  tope: DependenciasTope | null;
  datos: () => Promise<DatosPublicosMigue>;
}

export interface PedidoPublico {
  pregunta: string;
  historial: Turno[];
}

/** Las páginas del sitio y los locales de los datos: los únicos enlaces que se muestran. */
export function validadorPublico(d: DatosPublicosMigue) {
  const paginas = new Map<string, string>(PAGINAS_PARA_MIGUE.map((p) => [p.ruta, p.nombre]));
  const locales = rutasDeLocales(d);
  return (href: string): string | null => paginas.get(href) ?? locales.get(href) ?? null;
}

/** Las fichas del buscador: lo que dice el sitio, los locales y los beneficios. */
export function fichasPublicas(d: DatosPublicosMigue): Ficha[] {
  const nombreDe = new Map<string, string>(PAGINAS_PARA_MIGUE.map((p) => [p.ruta, p.nombre]));
  const fichas: Ficha[] = FICHAS_DEL_SITIO.map((f) => ({
    titulo: f.tema,
    texto: f.texto,
    enlace: f.enlace ? { href: f.enlace, etiqueta: nombreDe.get(f.enlace) ?? "Ver" } : undefined,
  }));
  for (const l of d.locales) {
    const ejemplo = l.esEjemplo ? " Es un local de ejemplo, para mostrar cómo funciona la plataforma." : "";
    fichas.push({
      titulo: `${l.nombre} ${l.rubro}`,
      texto: `${l.nombre} (${l.rubro}) está en ${l.ubicacion}.${l.horarios ? ` Horarios: ${l.horarios}.` : ""}${ejemplo}`,
      enlace: { href: `/locales/${l.slug}`, etiqueta: l.nombre },
    });
  }
  for (const c of d.cupones) {
    const ejemplo = c.esEjemplo ? " Es un beneficio de ejemplo." : "";
    fichas.push({
      titulo: `${c.titulo} ${c.sello}`,
      texto: `${c.sello}: ${c.titulo}, en ${c.local}, hasta el ${c.vence}.${c.diasYHorarios ? ` ${c.diasYHorarios}.` : ""}${ejemplo}`,
      enlace: { href: "/beneficios", etiqueta: "Beneficios" },
    });
  }
  return fichas;
}

const SIN_NADA_PUBLICO = {
  texto: "Eso no lo tengo. Te puedo contar sobre el Mercado, los beneficios de los locales, los Tucus y cómo sumar tu comercio.",
  enlaces: [{ href: "/beneficios", etiqueta: "Beneficios" }],
  resuelta: false,
};

export async function responderPublico(deps: DependenciasMiguePublico, pedido: PedidoPublico, ip: string | null): Promise<RespuestaMigue> {
  const base = { modelo: null, tokensEntrada: null, tokensSalida: null };
  if (tieneDatoPersonal(pedido.pregunta)) {
    return { respuesta: MENSAJE_DATO_PERSONAL_PUBLICO, enlaces: [], resultado: "rechazada", resuelta: false, ...base };
  }

  const charla = atajoDeCharla(pedido.pregunta, pedido.historial.length === 0, PRESENTACION_PUBLICA);
  if (charla) return { respuesta: charla.texto, enlaces: charla.enlaces, resultado: "respondida", resuelta: true, ...base };

  const datos = await deps.datos();
  let resultado: ResultadoConsulta = "fallback";
  if (deps.conexion.clave && deps.tope) {
    const tope = await contarConsulta(deps.tope, { tipo: "ip", ip });
    if (!tope.permitido) {
      resultado = "tope";
    } else {
      const r = await pedirAlModelo(deps.conexion, {
        mensajes: armarMensajes([INSTRUCCIONES_PUBLICO, datosEnTexto(datos)], pedido.historial, pedido.pregunta),
        maxTokens: MAXIMO_TOKENS_PUBLICO,
      });
      if (r?.contenido) {
        const interpretada = interpretarRespuesta(r.contenido, validadorPublico(datos));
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
      // Si el modelo no contestó, el buscador, a propósito.
    }
  }

  const b = responderSinModelo(pedido.pregunta, fichasPublicas(datos), SIN_NADA_PUBLICO);
  return { respuesta: b.texto, enlaces: b.enlaces, resultado, resuelta: b.resuelta, ...base };
}
