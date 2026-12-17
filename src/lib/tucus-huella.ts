import { createHmac, timingSafeEqual } from "node:crypto";

import type { MotivoDeTucus } from "@prisma/client";

/**
 * La cadena de huellas de la libreta de Tucus: lo que permite **probar** que
 * los Tucus de una cuenta salieron de donde el registro dice.
 *
 * Cada renglón de una cuenta lleva un número (1, 2, 3…) y una huella: un HMAC
 * de su contenido más la huella del renglón anterior. Entonces:
 *
 *  · Si alguien cambia un renglón a mano en la base —le pone 1000 donde decía
 *    10—, su huella deja de coincidir.
 *  · Si borra o intercala uno, se rompe la numeración o la huella del
 *    siguiente.
 *  · Si además recalcula las huellas para tapar el cambio, necesita
 *    `TUCUS_SECRETO`, que vive en el servidor y no en la base.
 *  · Si borra el último renglón y ajusta el saldo, la cadena sigue cerrando
 *    hasta el anterior: por eso la verificación compara también la suma con
 *    `saldoTucus`, y quien quiera tapar eso tiene que tocar dos tablas. Lo que
 *    no detecta es que se borre el último renglón **y** se ajuste el saldo a
 *    mano a la vez; para eso están los respaldos diarios de la base.
 *
 * Es lógica pura: la clave entra como argumento, salvo en `claveDeLibreta`.
 */

/**
 * Las versiones del formato. Los renglones viejos se siguen verificando con la
 * suya:
 *
 *  · `v1`: los de cuando los Tucus eran del Mercado, sin local.
 *  · `v2`: los de ahora, que suman el local y la compra.
 *  · `v3`: los de un canje de cupón pagado con Tucus, que suman el canje.
 *
 * Cuál se usa lo decide el renglón mismo: sin local es `v1`, con canje es
 * `v3` y si no `v2`. Ponerle a mano un local o un canje nulo a un renglón no
 * sirve para esconder nada: se lo verifica con otra versión, que es otro
 * texto, y la huella no coincide.
 */
const V1 = "v1";
const V2 = "v2";
const V3 = "v3";

/** La huella «anterior» del primer renglón de cada cuenta. */
export const HUELLA_INICIAL = "";

/** Lo que entra en la huella de un renglón. */
export interface RenglonParaHuella {
  usuarioId: string;
  numero: number;
  cantidad: number;
  motivo: MotivoDeTucus;
  visitaId: string | null;
  /** El local. Nulo sólo en los renglones `v1`. */
  comercioId: string | null;
  compraId: string | null;
  /** El canje de cupón. Nulo salvo en los renglones `v3`. Opcional para que
   *  los renglones de antes, que no lo tienen, se sigan pasando igual. */
  canjeId?: string | null;
  /** El saldo en el local después del renglón. Nulo sólo en los `v1`. */
  saldoEnLocal: number | null;
  creadoEn: Date;
  disponibleDesde: Date;
}

/**
 * La huella de un renglón, en hexadecimal.
 *
 * Los campos van separados por `|` y en un orden fijo; ninguno puede traer un
 * `|` (son UUID, números, nombres de enum y fechas ISO), así que dos renglones
 * distintos nunca arman el mismo texto.
 */
export function huellaDeRenglon(
  renglon: RenglonParaHuella,
  anterior: string,
  clave: string,
): string {
  const contenido = (
    renglon.comercioId === null
      ? [
          V1,
          renglon.usuarioId,
          renglon.numero,
          renglon.cantidad,
          renglon.motivo,
          renglon.visitaId ?? "-",
          renglon.creadoEn.toISOString(),
          renglon.disponibleDesde.toISOString(),
          anterior,
        ]
      : [
          renglon.canjeId ? V3 : V2,
          renglon.usuarioId,
          renglon.numero,
          renglon.comercioId,
          renglon.cantidad,
          renglon.motivo,
          renglon.visitaId ?? "-",
          renglon.compraId ?? "-",
          ...(renglon.canjeId ? [renglon.canjeId] : []),
          renglon.saldoEnLocal ?? "-",
          renglon.creadoEn.toISOString(),
          renglon.disponibleDesde.toISOString(),
          anterior,
        ]
  ).join("|");
  return createHmac("sha256", clave).update(contenido).digest("hex");
}

/** Para comparar huellas sin filtrar por el tiempo cuántos caracteres coinciden. */
function iguales(una: string, otra: string): boolean {
  const a = Buffer.from(una);
  const b = Buffer.from(otra);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Clave de desarrollo: sólo fuera de producción y sólo si falta la variable. */
const CLAVE_DE_DESARROLLO = "tucus-desarrollo-no-usar-en-produccion-0000";

/**
 * La clave de las huellas: `TUCUS_SECRETO`.
 *
 * En producción es obligatoria —sin ella no se escribe ni se verifica nada—,
 * igual que `SESION_SECRETO`. En desarrollo, si falta, se usa una fija: las
 * huellas de una base local no prueban nada ante nadie.
 *
 * **No se rota.** Cambiarla deja todas las huellas viejas sin poder
 * verificarse. Se genera una vez con `openssl rand -hex 32` y se guarda junto
 * con los respaldos.
 */
export function claveDeLibreta(): string {
  const valor = process.env.TUCUS_SECRETO;
  if (valor && valor.length >= 32) return valor;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Falta TUCUS_SECRETO, o es más corta que 32 caracteres. Generá una con: openssl rand -hex 32",
    );
  }
  return CLAVE_DE_DESARROLLO;
}

/** Un renglón tal como está en la base. */
export interface RenglonGuardado extends RenglonParaHuella {
  huella: string;
}

export type ResultadoDeVerificacion =
  | { ok: true; renglones: number; suma: number }
  | {
      ok: false;
      problema: "numeracion" | "huella" | "saldo" | "saldo-local";
      /** El primer renglón donde se rompe; en `saldo` y `saldo-local`, ninguno. */
      numero: number | null;
      /** En `saldo-local`: el local que no cierra, y lo guardado ahí. */
      comercioId?: string;
      guardado?: number;
      renglones: number;
      suma: number;
    };

/**
 * Verifica la libreta entera de una cuenta.
 *
 * `renglones` tiene que venir ordenado por `numero`. Se fija, en este orden:
 * que la numeración empiece en 1 y no salte, que cada huella sea la que
 * corresponde, que la suma dé el saldo guardado y, si se pasan, que la suma
 * en cada local dé el saldo guardado en ese local.
 */
export function verificarLibreta(
  renglones: readonly RenglonGuardado[],
  saldo: number,
  clave: string,
  saldosPorLocal?: ReadonlyMap<string, number>,
): ResultadoDeVerificacion {
  let anterior = HUELLA_INICIAL;
  let suma = 0;

  for (const [indice, renglon] of renglones.entries()) {
    suma += renglon.cantidad;
    if (renglon.numero !== indice + 1) {
      return { ok: false, problema: "numeracion", numero: indice + 1, renglones: renglones.length, suma };
    }
    if (!iguales(renglon.huella, huellaDeRenglon(renglon, anterior, clave))) {
      return { ok: false, problema: "huella", numero: renglon.numero, renglones: renglones.length, suma };
    }
    anterior = renglon.huella;
  }

  if (suma !== saldo) {
    return { ok: false, problema: "saldo", numero: null, renglones: renglones.length, suma };
  }

  if (saldosPorLocal) {
    const sumas = new Map<string, number>();
    for (const renglon of renglones) {
      if (renglon.comercioId === null) continue;
      sumas.set(renglon.comercioId, (sumas.get(renglon.comercioId) ?? 0) + renglon.cantidad);
    }
    for (const comercioId of new Set([...sumas.keys(), ...saldosPorLocal.keys()])) {
      const enLibreta = sumas.get(comercioId) ?? 0;
      const guardado = saldosPorLocal.get(comercioId) ?? 0;
      if (enLibreta !== guardado) {
        return {
          ok: false,
          problema: "saldo-local",
          numero: null,
          comercioId,
          guardado,
          renglones: renglones.length,
          suma: enLibreta,
        };
      }
    }
  }
  return { ok: true, renglones: renglones.length, suma };
}

/** Lo que dice la verificación, para el personal municipal. */
export function textoDeVerificacion(resultado: ResultadoDeVerificacion, saldo: number): string {
  if (resultado.ok) {
    return `Registro íntegro: ${resultado.renglones} movimientos encadenados, y suman el saldo.`;
  }
  switch (resultado.problema) {
    case "numeracion":
      return `Falta o sobra un movimiento a partir del número ${resultado.numero}: alguien borró o agregó renglones por fuera de la aplicación.`;
    case "huella":
      return `El movimiento número ${resultado.numero} no coincide con su huella: fue modificado por fuera de la aplicación.`;
    case "saldo":
      return `Los movimientos suman ${resultado.suma} pero el saldo guardado es ${saldo}: el saldo fue modificado por fuera de la aplicación.`;
    case "saldo-local":
      return `En un local, los movimientos suman ${resultado.suma} pero el saldo guardado ahí es ${resultado.guardado ?? 0}: el saldo de ese local fue modificado por fuera de la aplicación.`;
  }
}
