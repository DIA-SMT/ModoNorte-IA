import { afterEach, describe, expect, it } from "vitest";

import { esBucketPublico, partirRuta, urlPublica } from "@/lib/media";

/**
 * Cómo se arma la URL de un archivo guardado.
 *
 * En la base se guarda siempre la misma ruta (`comercios/abc.webp`), y con qué
 * prefijo se lee depende del entorno. Estos casos fijan esa decisión.
 */

const ENTORNO = { ...process.env };
afterEach(() => {
  process.env = { ...ENTORNO };
});

describe("urlPublica", () => {
  it("devuelve null cuando no hay ruta", () => {
    expect(urlPublica(null)).toBeNull();
    expect(urlPublica(undefined)).toBeNull();
    expect(urlPublica("")).toBeNull();
  });

  it("usa el prefijo configurado", () => {
    process.env.NEXT_PUBLIC_ARCHIVOS_URL = "/archivos";

    expect(urlPublica("comercios/abc.webp")).toBe("/archivos/comercios/abc.webp");
  });

  it("no duplica la barra si el prefijo ya la trae", () => {
    process.env.NEXT_PUBLIC_ARCHIVOS_URL = "/archivos/";

    expect(urlPublica("cupones/abc.webp")).toBe("/archivos/cupones/abc.webp");
  });

  it("sin la variable cae en la ruta de este mismo sitio", () => {
    delete process.env.NEXT_PUBLIC_ARCHIVOS_URL;

    expect(urlPublica("comercios/abc.webp")).toBe("/archivos/comercios/abc.webp");
  });

  it("vacía es lo mismo que ausente, como la deja el .env.example", () => {
    process.env.NEXT_PUBLIC_ARCHIVOS_URL = "";

    expect(urlPublica("comercios/abc.webp")).toBe("/archivos/comercios/abc.webp");
  });

  it("deja pasar una ruta absoluta tal cual", () => {
    process.env.NEXT_PUBLIC_ARCHIVOS_URL = "/archivos";

    expect(urlPublica("/mercado/una-foto.webp")).toBe("/mercado/una-foto.webp");
  });

  it("deja pasar una URL completa tal cual", () => {
    process.env.NEXT_PUBLIC_ARCHIVOS_URL = "/archivos";

    expect(urlPublica("https://otro.sitio/foto.webp")).toBe(
      "https://otro.sitio/foto.webp",
    );
  });
});

describe("partirRuta", () => {
  it("separa el bucket del objeto, que puede tener carpetas", () => {
    expect(partirRuta("comercios/abc.webp")).toEqual({
      bucket: "comercios",
      objeto: "abc.webp",
    });
    expect(partirRuta("cupones/local-7/abc.webp")).toEqual({
      bucket: "cupones",
      objeto: "local-7/abc.webp",
    });
  });

  it("no acepta una ruta sin bucket o sin objeto", () => {
    expect(partirRuta("suelta.webp")).toBeNull();
    expect(partirRuta("/abc.webp")).toBeNull();
    expect(partirRuta("comercios/")).toBeNull();
    expect(partirRuta("")).toBeNull();
  });
});

describe("esBucketPublico", () => {
  it("conoce los dos buckets del Mercado y ninguno más", () => {
    expect(esBucketPublico("comercios")).toBe(true);
    expect(esBucketPublico("cupones")).toBe(true);

    expect(esBucketPublico("comprobantes")).toBe(false);
    expect(esBucketPublico("Comercios")).toBe(false);
    expect(esBucketPublico("..")).toBe(false);
    expect(esBucketPublico("")).toBe(false);
  });
});
