import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * La ruta que entrega los archivos públicos.
 *
 * Todos los buckets viven en la misma carpeta, separados sólo por el nombre.
 * La lista blanca de `BUCKETS_PUBLICOS` es lo único que decide qué sale por
 * esta puerta: hoy no hay nada privado guardado, pero el día que lo haya va a
 * estar al lado de los logos. Estos casos existen para que nadie «simplifique»
 * la lista sin enterarse.
 */

const ENTORNO = { ...process.env };
let raiz: string;

beforeEach(async () => {
  raiz = await mkdtemp(path.join(tmpdir(), "mercado-publicos-"));
  process.env.ALMACENAMIENTO_LOCAL = raiz;
  vi.resetModules();
});

afterEach(() => {
  process.env = { ...ENTORNO };
  vi.resetModules();
});

async function pedirSinCrear(segmentos: string[]): Promise<Response> {
  const { GET } = await import("@/app/archivos/[...ruta]/route");
  return GET(new Request(`http://local/archivos/${segmentos.join("/")}`), {
    params: Promise.resolve({ ruta: segmentos }),
  });
}

/** Deja un archivo en el disco y pide esa misma ruta por la vía pública. */
async function pedir(rutaLogica: string): Promise<Response> {
  const destino = path.join(raiz, rutaLogica);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, "contenido");

  return pedirSinCrear(rutaLogica.split("/"));
}

describe("GET /archivos/[...ruta]", () => {
  it("entrega un archivo de un bucket publico", async () => {
    const respuesta = await pedir("comercios/abc.webp");

    expect(respuesta.status).toBe(200);
    expect(await respuesta.text()).toBe("contenido");
    expect(respuesta.headers.get("content-type")).toBe("image/webp");
    expect(respuesta.headers.get("cache-control")).toContain("immutable");
    expect(respuesta.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("tambien del otro bucket, y adentro de una carpeta", async () => {
    const respuesta = await pedir("cupones/comercio-7/abc.webp");

    expect(respuesta.status).toBe(200);
  });

  it("NO entrega nada de un bucket que no esta en la lista, aunque el archivo exista", async () => {
    expect((await pedir("comprobantes/de-alguien.pdf")).status).toBe(404);
    expect((await pedir("secretos/cosas.webp")).status).toBe(404);
  });

  it("NO se sale de la raiz con un `..`", async () => {
    await writeFile(path.join(raiz, "..", "mercado-secreto.txt"), "no");

    const respuesta = await pedirSinCrear([
      "comercios",
      "..",
      "..",
      "mercado-secreto.txt",
    ]);

    expect(respuesta.status).toBe(404);
  });

  it("rechaza una ruta sin bucket", async () => {
    expect((await pedirSinCrear(["suelta.webp"])).status).toBe(400);
  });

  it("devuelve 404 si el archivo no existe", async () => {
    expect((await pedirSinCrear(["comercios", "no.webp"])).status).toBe(404);
  });
});
