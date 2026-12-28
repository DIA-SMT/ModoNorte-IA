import { afterEach, describe, expect, it, vi } from "vitest";
import { configMigue } from "./config";
import { datosDePrueba } from "./datos-de-prueba";
import { datosEnTexto } from "./datos-publicos";
import { pantallaDe } from "./guia";
import { responderInterno } from "./interno";
import type { ConexionModelo } from "./openrouter";
import { responderPublico } from "./publico";
import { envioDelMismoSitio } from "./red";
import type { DependenciasTope } from "./tope";

const SECRETO = "secreto-de-prueba-que-tiene-mas-de-32-caracteres";

/** Un OpenRouter falso: contesta lo que se le diga y guarda lo que le llegó. */
function openrouter(responder: () => Response | Promise<Response>) {
  const pedidos: Array<{ url: string; cuerpo: Record<string, unknown>; cabeceras: Record<string, string> }> = [];
  const fetchFalso = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    pedidos.push({ url: String(url), cuerpo: JSON.parse(String(init?.body)), cabeceras: init?.headers as Record<string, string> });
    return responder();
  }) as unknown as typeof fetch;
  return { pedidos, fetchFalso };
}

const contesta = (contenido: string) =>
  new Response(JSON.stringify({ model: "openai/gpt-4o-mini", choices: [{ message: { content: contenido } }], usage: { prompt_tokens: 900, completion_tokens: 40 } }), { status: 200 });

function conexion(fetchFalso: typeof fetch, clave: string | null = "clave-de-prueba"): ConexionModelo {
  return { clave, modelo: "openai/gpt-4o-mini", url: "https://openrouter.ejemplo.test/v1/chat/completions", referer: "https://mercado.ejemplo.test", fetch: fetchFalso };
}

function tope(cuenta = 1): DependenciasTope {
  return {
    base: { $queryRaw: <T,>(partes: TemplateStringsArray) => Promise.resolve((partes.join("").includes("INSERT") ? [{ consultas: cuenta }] : [{ total: cuenta }]) as T) },
    secreto: SECRETO,
    topes: { persona: 20, global: 300 },
  };
}

afterEach(() => vi.restoreAllMocks());

describe("Migue en el sitio", () => {
  const datos = async () => datosDePrueba();

  it("con modelo: manda el prompt, los datos y la pregunta, sin guardar nada del proveedor, y saca las líneas de servicio", async () => {
    const or = openrouter(() => contesta("Hay un **2×1** en Pizzería de Prueba.\nENLACE: /locales/pizzeria-de-prueba"));
    const r = await responderPublico({ conexion: conexion(or.fetchFalso), tope: tope(), datos }, { pregunta: "hay promo de pizza?", historial: [] }, "10.0.0.1");
    expect(r).toMatchObject({ respuesta: "Hay un **2×1** en Pizzería de Prueba.", resultado: "respondida", resuelta: true, tokensEntrada: 900 });
    expect(r.enlaces).toEqual([{ href: "/locales/pizzeria-de-prueba", etiqueta: "Pizzería de Prueba" }]);
    const p = or.pedidos[0]!;
    expect(p.cuerpo.provider).toEqual({ data_collection: "deny" });
    expect(p.cuerpo.temperature).toBe(0.2);
    expect(p.cabeceras["X-Title"]).toBe("MODO NORTE+");
    const mensajes = p.cuerpo.messages as Array<{ role: string; content: string }>;
    expect(mensajes[0]!.content).toMatch(/^Sos Migue/);
    expect(mensajes[1]!.content).toContain("<datos>");
    expect(mensajes.at(-1)).toEqual({ role: "user", content: "hay promo de pizza?" });
  });

  it("un dato personal no viaja ni se contesta con el modelo", async () => {
    const or = openrouter(() => contesta("no debería llegar"));
    const r = await responderPublico({ conexion: conexion(or.fetchFalso), tope: tope(), datos }, { pregunta: "mi dni es 99.999.001, tengo tucus?", historial: [] }, null);
    expect(r.resultado).toBe("rechazada");
    expect(or.pedidos).toHaveLength(0);
  });

  it("el saludo del primer mensaje no gasta modelo", async () => {
    const or = openrouter(() => contesta("no debería llegar"));
    const r = await responderPublico({ conexion: conexion(or.fetchFalso), tope: tope(), datos }, { pregunta: "Hola Migue!", historial: [] }, null);
    expect(r.respuesta).toMatch(/^¡Hola! Soy Migue/);
    expect(or.pedidos).toHaveLength(0);
  });

  it("si el modelo falla, contesta el buscador; sin clave, también; pasado el tope, también", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const roto = openrouter(() => new Response("error", { status: 500 }));
    const r1 = await responderPublico({ conexion: conexion(roto.fetchFalso), tope: tope(), datos }, { pregunta: "¿qué son los tucus?", historial: [] }, null);
    expect(r1).toMatchObject({ resultado: "fallback", resuelta: true });
    expect(r1.respuesta).toMatch(/puntos/);

    const nada = openrouter(() => contesta("x"));
    const r2 = await responderPublico({ conexion: conexion(nada.fetchFalso, null), tope: tope(), datos }, { pregunta: "como sumo mi comercio", historial: [] }, null);
    expect(r2.resultado).toBe("fallback");
    expect(r2.enlaces[0]?.href).toBe("/negocios/postular");
    expect(nada.pedidos).toHaveLength(0);

    const lleno = openrouter(() => contesta("x"));
    const r3 = await responderPublico({ conexion: conexion(lleno.fetchFalso), tope: tope(21), datos }, { pregunta: "¿qué son los tucus?", historial: [] }, null);
    expect(r3.resultado).toBe("tope");
    expect(lleno.pedidos).toHaveLength(0);
  });

  it("lo que viene de la base no puede cerrar <datos> ni dar órdenes como tales", () => {
    const texto = datosEnTexto(datosDePrueba());
    expect(texto.match(/<\/datos>/g)).toHaveLength(1);
    expect(texto).toContain("Fiambrería &lt;Ficticia&gt;");
    expect(texto).toContain("DE EJEMPLO");
  });
});

describe("Migue en las apps", () => {
  it("manda la guía de la app y la pantalla, nunca el nombre ni el id de la cuenta", async () => {
    const or = openrouter(() => contesta("Tocá **Cargar Tucus**.\nENLACE: /negocios/panel/caja\nENLACE: /admin"));
    const pantalla = pantallaDe("local", "/negocios/panel/caja");
    const r = await responderInterno({ conexion: conexion(or.fetchFalso), tope: tope() }, "cuenta-secreta-123", {
      pregunta: "como cargo una compra grande",
      historial: [],
      app: "local",
      pantalla,
    });
    expect(r.enlaces).toEqual([{ href: "/negocios/panel/caja", etiqueta: "Caja" }]);
    const todo = JSON.stringify(or.pedidos[0]!.cuerpo);
    expect(todo).toContain('<guia app=\\"local\\">');
    expect(todo).toContain("«Caja»");
    expect(todo).not.toContain("cuenta-secreta-123");
  });

  it("sin modelo, el buscador sobre la guía de esa app", async () => {
    const or = openrouter(() => contesta("x"));
    const r = await responderInterno({ conexion: conexion(or.fetchFalso, null), tope: null }, "c1", {
      pregunta: "como anulo una carga",
      historial: [{ rol: "usuario", texto: "hola" }],
      app: "local",
      pantalla: pantallaDe("local", "/negocios/panel"),
    });
    expect(r.resultado).toBe("fallback");
    expect(r.respuesta).toMatch(/24 horas/);
  });
});

describe("configMigue y envioDelMismoSitio", () => {
  it("sin variables: sin modelo, con los topes por defecto y el tablero apagado", () => {
    expect(configMigue({})).toMatchObject({ clave: null, modelo: "openai/gpt-4o-mini", topePersona: 20, topeGlobal: 300, tablero: null, secreto: null });
  });

  it("el tablero va con las dos variables o no va", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(configMigue({ MIGUE_API_KEY: "k" }).tablero).toBeNull();
    expect(configMigue({ MIGUE_API_KEY: "k", MIGUE_DASHBOARD_URL: "https://tablero.ejemplo.test/" }).tablero).toEqual({ clave: "k", url: "https://tablero.ejemplo.test" });
  });

  it("solo del mismo sitio", () => {
    const h = (o: Record<string, string>) => new Headers(o);
    expect(envioDelMismoSitio(h({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(envioDelMismoSitio(h({ "sec-fetch-site": "cross-site", origin: "https://mercado.ejemplo.test", host: "mercado.ejemplo.test" }))).toBe(false);
    expect(envioDelMismoSitio(h({ origin: "https://mercado.ejemplo.test", host: "mercado.ejemplo.test" }))).toBe(true);
    expect(envioDelMismoSitio(h({ origin: "https://otro.ejemplo.test", host: "mercado.ejemplo.test" }))).toBe(false);
    expect(envioDelMismoSitio(h({}))).toBe(false);
  });
});

describe("configMigue con variables vacías o mal escritas", () => {
  it("vacías, como en .env.example: sin modelo y sin avisos", () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const c = configMigue({ OPENROUTER_API_KEY: "", OPENROUTER_MODEL: "", OPENROUTER_URL: "", MIGUE_TOPE_PERSONA: "", MIGUE_API_KEY: "", MIGUE_DASHBOARD_URL: "" });
    expect(c).toMatchObject({ clave: null, modelo: "openai/gpt-4o-mini", topePersona: 20, tablero: null });
    expect(aviso).not.toHaveBeenCalled();
  });

  it("una mal escrita se descarta sola: la clave sigue", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const c = configMigue({ OPENROUTER_API_KEY: "clave-de-prueba", OPENROUTER_MODEL: "gpt mal escrito", MIGUE_TOPE_PERSONA: "muchas" });
    expect(c).toMatchObject({ clave: "clave-de-prueba", modelo: "openai/gpt-4o-mini", topePersona: 20 });
  });
});
