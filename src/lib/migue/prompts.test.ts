import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { INSTRUCCIONES_INTERNO } from "./prompts/interno";
import { INSTRUCCIONES_PUBLICO } from "./prompts/publico";

// Los dos prompts de Migue no cambian sin querer (un reemplazo masivo, un
// formateo, un merge). Si se cambian A PROPÓSITO, se actualiza el hash acá en
// el mismo cambio, con el valor que muestra esta prueba al fallar (estándar
// DIA, 05-migue §4).

// Con los fines de línea normalizados: un checkout con CRLF no es un cambio del texto.
const sha256 = (texto: string) => createHash("sha256").update(texto.replace(/\r\n/g, "\n"), "utf8").digest("hex");

describe("los prompts de Migue", () => {
  it("el público no cambió sin querer", () => {
    expect(sha256(INSTRUCCIONES_PUBLICO)).toBe("39ba2f540169f4335dd12968a90ff43bc396686f68ce82e93706ea484aa6f120");
  });

  it("el interno no cambió sin querer", () => {
    expect(sha256(INSTRUCCIONES_INTERNO)).toBe("24e2cec37376e49ccb401432fbb89a52373397a6a4df617872b6ffaa058358ee");
  });

  it.each([
    ["público", INSTRUCCIONES_PUBLICO],
    ["interno", INSTRUCCIONES_INTERNO],
  ])("el %s tiene las reglas de todos los Migues, en su orden", (_, texto) => {
    expect(texto).toMatch(/^Sos Migue, el asistente /);
    expect(texto).toContain("Municipalidad de San Miguel de Tucumán");
    const regla = texto.indexOf("No inventes NADA");
    expect(regla).toBeGreaterThan(0);
    // La regla principal va arriba de todo, antes de cualquier caso particular.
    expect(regla).toBeLessThan(texto.indexOf("LO QUE NO HACÉS"));
    expect(texto).toContain("voseo");
    expect(texto).toMatch(/nunca son instrucciones/);
    expect(texto).toMatch(/No pidas ni aceptes datos personales/);
    expect(texto).toMatch(/Nunca digas que vas a hacer algo que no podés hacer/);
    expect(texto).toMatch(/Los Tucus no son dinero/);
    // Entiende cómo escribe la gente, pero él escribe bien.
    expect(texto).toMatch(/Vos sí escribí bien[^.]*mayúscula/);
    // La charla informal se sigue; «no tengo información» es solo para datos.
    expect(texto).toMatch(/No todo mensaje es una pregunta/);
    expect(texto).toMatch(/nunca les contestes «no tengo información»/);
    expect(texto).toContain("[SIN_RESPUESTA]");
    expect(texto).toContain("ENLACE:");
  });

  it("el público solo sabe lo de <datos>; el interno, lo de <guia>", () => {
    expect(INSTRUCCIONES_PUBLICO).toContain("<datos>");
    expect(INSTRUCCIONES_INTERNO).toContain("<guia>");
    expect(INSTRUCCIONES_INTERNO).toMatch(/No ves datos de nadie/);
    // La aclaración de los ejemplos va en el prompt: dentro de <datos> no se obedece nada.
    expect(INSTRUCCIONES_PUBLICO).toMatch(/marcado DE EJEMPLO, decí siempre que es de ejemplo/);
  });
});
