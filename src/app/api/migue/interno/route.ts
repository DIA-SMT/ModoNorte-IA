import { NextResponse, type NextRequest } from "next/server";
import { esApp, pantallaDe, pantallaPorId, type AppMigue } from "@/lib/migue/guia";
import { responderInterno } from "@/lib/migue/interno";
import { historialValido, LARGO_MAXIMO_INTERNO } from "@/lib/migue/limites";
import { log, resumenError } from "@/lib/migue/log";
import { envioDelMismoSitio } from "@/lib/migue/red";
import { dependenciasInterno, purgarSiToca, registrar, reportarAlTablero } from "@/lib/migue/servidor";
import { leerSesion } from "@/lib/session";

/**
 * POST /api/migue/interno: Migue dentro de las apps, con sesión (estándar DIA,
 * 05-migue §2). `{ pregunta, app, pantalla?, historial? }` → `{ respuesta, enlaces }`.
 *
 * La sesión se lee acá, contra la base (`leerSesion`): sin ella, 401. La app
 * que pide el chat se respeta solo si la cuenta la puede usar; si no, vale la
 * de su rol. Así nadie le saca a Migue la guía de la administración sin ser
 * administración (aunque esa guía no tiene nada reservado).
 *
 * Solo llegan acá las preguntas libres: las de cada pantalla traen su
 * respuesta escrita y se contestan en el navegador.
 */

export const dynamic = "force-dynamic";

const CABECERAS = { "Cache-Control": "private, no-store" };

/** Qué apps puede usar cada rol, y cuál es la suya. */
const APPS_DEL_ROL: Record<string, readonly AppMigue[]> = {
  VECINO: ["tucus"],
  COMERCIANTE: ["local", "tucus"],
  ADMIN: ["admin"],
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const sesion = await leerSesion();
  if (!sesion) return NextResponse.json({ error: "Sin sesión" }, { status: 401, headers: CABECERAS });
  if (!envioDelMismoSitio(request.headers)) return NextResponse.json({ error: "Origen no permitido" }, { status: 403, headers: CABECERAS });
  let cuerpo: { pregunta?: unknown; app?: unknown; pantalla?: unknown; historial?: unknown };
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400, headers: CABECERAS });
  }
  const pregunta = typeof cuerpo?.pregunta === "string" ? cuerpo.pregunta.replace(/\s+/g, " ").trim() : "";
  if (!pregunta) return NextResponse.json({ error: "Falta la pregunta" }, { status: 400, headers: CABECERAS });
  if (pregunta.length > LARGO_MAXIMO_INTERNO) {
    return NextResponse.json({ error: `La pregunta es muy larga: hasta ${LARGO_MAXIMO_INTERNO} caracteres.` }, { status: 400, headers: CABECERAS });
  }

  const permitidas = APPS_DEL_ROL[sesion.rol] ?? ["tucus"];
  const app: AppMigue = esApp(cuerpo.app) && permitidas.includes(cuerpo.app) ? cuerpo.app : (permitidas[0] ?? "tucus");
  // Una pantalla que no se conoce no es un error: el chat pudo quedar viejo después de un despliegue.
  const pedida = pantallaPorId(cuerpo.pantalla);
  const pantalla = pedida && pedida.app === app ? pedida : pantallaDe(app, "");

  const empezo = new Date();
  const registro = { canal: "interno" as const, usuarioId: sesion.id, pantalla: pantalla.id, pregunta };
  try {
    const r = await responderInterno(dependenciasInterno(), sesion.id, { pregunta, historial: historialValido(cuerpo.historial), app, pantalla });
    await registrar({ ...registro, resultado: r.resultado, duracionMs: Date.now() - empezo.getTime(), modelo: r.modelo, tokensEntrada: r.tokensEntrada, tokensSalida: r.tokensSalida, respuesta: r.respuesta });
    reportarAlTablero("interno", r.resuelta, empezo);
    purgarSiToca();
    return NextResponse.json({ respuesta: r.respuesta, enlaces: r.enlaces }, { headers: CABECERAS });
  } catch (error) {
    log.error("migue.interno_fallo", resumenError(error));
    await registrar({ ...registro, resultado: "error", duracionMs: Date.now() - empezo.getTime(), respuesta: "" });
    reportarAlTablero("interno", false, empezo);
    return NextResponse.json({ error: "No pude responder ahora" }, { status: 500, headers: CABECERAS });
  }
}
