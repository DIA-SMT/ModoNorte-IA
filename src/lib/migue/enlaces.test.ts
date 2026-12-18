import { describe, expect, it } from "vitest";
import { datosDePrueba } from "./datos-de-prueba";
import { interpretarRespuesta } from "./enlaces";
import { enlacesDeLaApp } from "./guia";
import { validadorPublico } from "./publico";

const publico = validadorPublico(datosDePrueba());

describe("interpretarRespuesta: las líneas de servicio, como las escribe el modelo", () => {
  it.each([
    "Los ves en la página de beneficios.\nENLACE: /beneficios",
    "Los ves en la página de beneficios.\n**ENLACE:** /beneficios",
    "Los ves en la página de beneficios.\n- ENLACE: [Beneficios](/beneficios)",
    "Los ves en la página de beneficios.\n> ENLACE: /beneficios/",
    "Los ves en la página de beneficios.\nENLACES: /beneficios, /inventada",
  ])("saca la línea y deja el enlace válido: %j", (crudo) => {
    expect(interpretarRespuesta(crudo, publico)).toEqual({
      texto: "Los ves en la página de beneficios.",
      enlaces: [{ href: "/beneficios", etiqueta: "Beneficios" }],
      sinRespuesta: false,
    });
  });

  it("la marca de sin respuesta se saca del texto y se informa", () => {
    expect(interpretarRespuesta("Eso no lo tengo. [SIN_RESPUESTA]\nENLACE: /negocios", publico)).toEqual({
      texto: "Eso no lo tengo.",
      enlaces: [{ href: "/negocios", etiqueta: "Negocios" }],
      sinRespuesta: true,
    });
  });

  it("un local de los datos sí; uno inventado y una URL de afuera, no", () => {
    const r = interpretarRespuesta("Mirá [este sitio](https://otro.ejemplo.test/x).\nENLACE: /locales/pizzeria-de-prueba\nENLACE: /locales/inventado", publico);
    expect(r.enlaces).toEqual([{ href: "/locales/pizzeria-de-prueba", etiqueta: "Pizzería de Prueba" }]);
    expect(r.texto).not.toContain("http");
  });

  it("en una app, solo sus pantallas: las de otra app no", () => {
    const local = enlacesDeLaApp("local");
    const r = interpretarRespuesta("Andá a la caja.\nENLACE: /negocios/panel/caja\nENLACE: /admin/comercios", (h) => local.get(h) ?? null);
    expect(r.enlaces).toEqual([{ href: "/negocios/panel/caja", etiqueta: "Caja" }]);
  });
});
