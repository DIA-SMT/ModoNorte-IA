import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { emitirToken, leerToken } from "@/lib/auth/token";
import {
  firmarPendiente,
  leerPendiente,
  nombreDePila,
} from "@/lib/cidituc-pendiente";

/** Cada caso es una forma de entrar a un local ajeno. */

// Persona inventada: el CUIL no es de nadie.
const PERSONA = {
  id: "77",
  documento: "20123456781",
  nombre: "JUAN PEREZ",
  email: "juan@example.com",
};

beforeEach(() => {
  vi.stubEnv("SESION_SECRETO", "un-secreto-de-prueba-bien-largo-para-hs256");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("el acceso pendiente desde CiDiTuc", () => {
  it("lo que se firma es lo que se lee", async () => {
    expect(await leerPendiente(await firmarPendiente(PERSONA))).toEqual(
      PERSONA,
    );
  });

  it("sin cookie no hay nadie", async () => {
    expect(await leerPendiente(undefined)).toBeNull();
    expect(await leerPendiente("")).toBeNull();
  });

  it("rechaza uno con el documento cambiado", async () => {
    const [cabecera, , firma] = (await firmarPendiente(PERSONA)).split(".");
    const otro = Buffer.from(
      JSON.stringify({ doc: "27999999993", aud: "mercado:cidituc-boton" }),
    ).toString("base64url");
    expect(await leerPendiente(`${cabecera}.${otro}.${firma}`)).toBeNull();
  });

  it("rechaza uno firmado con otro secreto", async () => {
    const firmado = await firmarPendiente(PERSONA);
    vi.stubEnv("SESION_SECRETO", "otro-secreto-igual-de-largo-pero-distinto");
    expect(await leerPendiente(firmado)).toBeNull();
  });

  it("vence a los diez minutos", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-28T10:00:00-03:00"));
    const firmado = await firmarPendiente(PERSONA);
    vi.setSystemTime(new Date("2026-12-28T10:09:00-03:00"));
    expect(await leerPendiente(firmado)).not.toBeNull();
    vi.setSystemTime(new Date("2026-12-28T10:11:00-03:00"));
    expect(await leerPendiente(firmado)).toBeNull();
  });

  it("no sirve como sesión, ni una sesión sirve acá", async () => {
    expect(await leerToken(await firmarPendiente(PERSONA))).toBeNull();
    const sesion = await emitirToken("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "VECINO");
    expect(await leerPendiente(sesion)).toBeNull();
  });
});

it("nombreDePila", () => {
  expect(nombreDePila("JUAN CARLOS PEREZ")).toBe("Juan");
  expect(nombreDePila("ÑATA")).toBe("Ñata");
  expect(nombreDePila("  ")).toBeNull();
  expect(nombreDePila(null)).toBeNull();
});
