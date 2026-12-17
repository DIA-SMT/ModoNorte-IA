import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import {
  ESQUEMA_DE_RESPUESTA,
  INSTRUCCIONES_DE_MIGUE,
  leerRespuestaDeMigue,
  mensajeParaMigue,
  type DatosDelLocalParaMigue,
  type EstimadoDeMigue,
  type PedidoAMigue,
} from "@/lib/migue";
import type { ReglaDelLocal } from "@/lib/tucus";

/**
 * La llamada a Claude que hace Migue.
 *
 * Se activa sola cuando el servidor tiene `ANTHROPIC_API_KEY`. Sin la clave,
 * `migueEstaConectado()` es falso, la pantalla lo dice y no se llama a nada:
 * no hay costo hasta que la Municipalidad la cargue.
 */

const MODELO = "claude-opus-5-5";

/** ¿Hay con qué hablar con Claude? */
export function migueEstaConectado(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

let cliente: Anthropic | null = null;

function clienteDeAnthropic(): Anthropic {
  // Corto: el comerciante espera con el formulario abierto. Un reintento si
  // falla la red o hay demasiados pedidos; el SDK se encarga.
  cliente ??= new Anthropic({ timeout: 45_000, maxRetries: 1 });
  return cliente;
}

export type RespuestaDeMigue =
  | { ok: true; estimado: EstimadoDeMigue }
  | { ok: false; motivo: "desconectado" | "no-pudo" };

export async function pedirEstimadoAMigue(
  pedido: PedidoAMigue,
  regla: ReglaDelLocal,
  local: DatosDelLocalParaMigue,
): Promise<RespuestaDeMigue> {
  if (!migueEstaConectado()) return { ok: false, motivo: "desconectado" };

  try {
    const respuesta = await clienteDeAnthropic().beta.messages.create({
      model: MODELO,
      max_tokens: 4000,
      // Si Claude declina por una política, el servidor reintenta con otro
      // modelo en la misma llamada.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // Es una cuenta corta: poco esfuerzo alcanza y responde más rápido.
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: ESQUEMA_DE_RESPUESTA },
      },
      system: INSTRUCCIONES_DE_MIGUE,
      messages: [{ role: "user", content: mensajeParaMigue(pedido, regla, local) }],
    });

    if (respuesta.stop_reason === "refusal" || respuesta.stop_reason === "max_tokens") {
      return { ok: false, motivo: "no-pudo" };
    }
    const texto = respuesta.content
      .map((bloque) => (bloque.type === "text" ? bloque.text : ""))
      .join("");
    const estimado = leerRespuestaDeMigue(texto);
    return estimado ? { ok: true, estimado } : { ok: false, motivo: "no-pudo" };
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      // Sin el cuerpo: sólo el código, para no dejar datos del pedido en los registros.
      console.error(`Migue: la API de Anthropic respondió ${error.status ?? "sin estado"}.`);
      return { ok: false, motivo: "no-pudo" };
    }
    console.error("Migue: no se pudo llamar a la API de Anthropic.");
    return { ok: false, motivo: "no-pudo" };
  }
}
