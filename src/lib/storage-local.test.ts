import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Almacenamiento en el disco del servidor.
 *
 * El caso que de verdad importa es el del recorrido de rutas. La ruta
 * `/archivos` le pasa a `abrir` lo que venga en la URL; si un `..` pudiera
 * salirse de la raíz, esa ruta se convertiría en una forma de leer cualquier
 * archivo del servidor —el `.env` con el secreto de las sesiones, por ejemplo—.
 */

const ENTORNO = { ...process.env };
let raiz: string;

beforeEach(async () => {
  // Una carpeta adentro de otra, las dos temporales: así el «afuera de la
  // raíz» de las pruebas de recorrido también es descartable.
  const base = await mkdtemp(path.join(tmpdir(), "mercado-archivos-"));
  raiz = path.join(base, "raiz");
  process.env.ALMACENAMIENTO_LOCAL = raiz;
  vi.resetModules();
});

afterEach(() => {
  process.env = { ...ENTORNO };
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function almacenamientoLocal() {
  const { almacenamiento } = await import("@/lib/storage");
  return almacenamiento;
}

describe("almacenamiento en disco", () => {
  it("guarda un buffer y devuelve la ruta con el bucket adelante", async () => {
    const almacenamiento = await almacenamientoLocal();
    const ruta = await almacenamiento.guardarBuffer(
      Buffer.from("una foto"),
      "comercios",
    );

    expect(ruta).toMatch(/^comercios\/[0-9a-f-]+\.webp$/);
    expect(await readFile(path.join(raiz, ruta), "utf8")).toBe("una foto");
  });

  it("respeta la carpeta, que es lo que ata una imagen a su comercio", async () => {
    const almacenamiento = await almacenamientoLocal();
    const ruta = await almacenamiento.guardarBuffer(Buffer.from("x"), "cupones", {
      carpeta: "comercio-7",
    });

    expect(ruta).toMatch(/^cupones\/comercio-7\//);
  });

  it("lee de vuelta lo que guardo, con su tipo", async () => {
    const almacenamiento = await almacenamientoLocal();
    const ruta = await almacenamiento.guardarBuffer(
      Buffer.from("foto"),
      "comercios",
    );

    const archivo = await almacenamiento.abrir(ruta);
    expect(archivo?.contenido.toString()).toBe("foto");
    expect(archivo?.tipoMime).toBe("image/webp");
  });

  it("NO lee un archivo de afuera de la raiz", async () => {
    // El caso que justifica la comprobacion: un `..` en la ruta.
    const almacenamiento = await almacenamientoLocal();
    await almacenamiento.guardarBuffer(Buffer.from("x"), "comercios");

    const secreto = path.join(raiz, "..", "secreto.txt");
    await writeFile(secreto, "no se puede ver");

    expect(await almacenamiento.abrir("comercios/../../secreto.txt")).toBeNull();
    expect(await almacenamiento.abrir("comercios/../../../etc/passwd")).toBeNull();
  });

  it("tampoco borra afuera de la raiz", async () => {
    const almacenamiento = await almacenamientoLocal();
    await almacenamiento.guardarBuffer(Buffer.from("x"), "comercios");

    const vecino = path.join(raiz, "..", "vecino.txt");
    await writeFile(vecino, "sigo aca");

    await almacenamiento.eliminar("comercios/../../vecino.txt");

    expect(await readFile(vecino, "utf8")).toBe("sigo aca");
  });

  it("devuelve null para una ruta sin bucket", async () => {
    const almacenamiento = await almacenamientoLocal();
    expect(await almacenamiento.abrir("suelta.webp")).toBeNull();
  });

  it("devuelve null si el archivo no existe", async () => {
    const almacenamiento = await almacenamientoLocal();
    expect(await almacenamiento.abrir("comercios/no-esta.webp")).toBeNull();
  });

  it("elimina lo que guardo", async () => {
    const almacenamiento = await almacenamientoLocal();
    const ruta = await almacenamiento.guardarBuffer(Buffer.from("x"), "cupones");

    await almacenamiento.eliminar(ruta);

    expect(await almacenamiento.abrir(ruta)).toBeNull();
  });

  it("elimina sin romperse si el archivo ya no esta", async () => {
    const almacenamiento = await almacenamientoLocal();
    await expect(
      almacenamiento.eliminar("comercios/nunca-existio.webp"),
    ).resolves.toBeUndefined();
  });

  it("dos guardados no se pisan: cada uno lleva su nombre", async () => {
    const almacenamiento = await almacenamientoLocal();
    const primera = await almacenamiento.guardarBuffer(
      Buffer.from("primero"),
      "comercios",
    );
    const segunda = await almacenamiento.guardarBuffer(
      Buffer.from("segundo"),
      "comercios",
    );

    expect(segunda).not.toBe(primera);
    expect(await readFile(path.join(raiz, primera), "utf8")).toBe("primero");
    expect(await readFile(path.join(raiz, segunda), "utf8")).toBe("segundo");
  });
});

describe("donde se guarda cuando nadie lo dijo", () => {
  it("en produccion falla con un mensaje claro, en vez de elegir una carpeta", async () => {
    // El default caería adentro de la versión desplegada, y cada despliegue
    // estrenaría un disco vacío.
    delete process.env.ALMACENAMIENTO_LOCAL;
    vi.stubEnv("NODE_ENV", "production");

    const almacenamiento = await almacenamientoLocal();

    await expect(
      almacenamiento.guardarBuffer(Buffer.from("x"), "comercios"),
    ).rejects.toThrow(/ALMACENAMIENTO_LOCAL/);
  });

  it("importar el modulo no falla aunque falte: se lee al usarlo", async () => {
    // `next build` importa este archivo con NODE_ENV=production y sin la
    // variable. Construir no puede depender de ella.
    delete process.env.ALMACENAMIENTO_LOCAL;
    vi.stubEnv("NODE_ENV", "production");

    await expect(import("@/lib/storage")).resolves.toBeDefined();
  });
});
