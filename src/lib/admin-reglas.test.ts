import type { EstadoComercio, EstadoCupon } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  DECISIONES_DE_COMERCIO,
  decisionesPosibles,
  puedeLevantarsePausa,
  puedePausarseDesdeAdmin,
  transicionDeComercio,
  type DecisionDeComercio,
} from "@/lib/admin-reglas";

/**
 * Estas reglas son lo que la Municipalidad puede hacerle al alta de un local.
 * Un error acá no rompe una pantalla: publica un comercio que nadie revisó, o
 * deja sin registro por qué se lo sacó.
 */

const ESTADOS: EstadoComercio[] = ["PENDIENTE", "APROBADO", "RECHAZADO"];
const DECISIONES: DecisionDeComercio[] = [
  "aprobar",
  "rechazar",
  "suspender",
  "reabrir",
];

describe("transicionDeComercio", () => {
  it("permite exactamente cuatro transiciones", () => {
    const permitidas: string[] = [];
    for (const estado of ESTADOS) {
      for (const decision of DECISIONES) {
        const veredicto = transicionDeComercio(estado, decision);
        if (veredicto.ok) {
          permitidas.push(`${estado} -${decision}-> ${veredicto.hasta}`);
        }
      }
    }

    expect(permitidas.sort()).toEqual(
      [
        "PENDIENTE -aprobar-> APROBADO",
        "PENDIENTE -rechazar-> RECHAZADO",
        "APROBADO -suspender-> RECHAZADO",
        "RECHAZADO -reabrir-> PENDIENTE",
      ].sort(),
    );
  });

  it("de rechazado no se aprueba directo: hay que reabrir y revisar", () => {
    const veredicto = transicionDeComercio("RECHAZADO", "aprobar");
    expect(veredicto.ok).toBe(false);
  });

  it("a un local aprobado no se lo «rechaza»: se lo suspende", () => {
    expect(transicionDeComercio("APROBADO", "rechazar").ok).toBe(false);
    expect(transicionDeComercio("APROBADO", "suspender").ok).toBe(true);
  });

  it("no se decide dos veces lo mismo", () => {
    expect(transicionDeComercio("APROBADO", "aprobar").ok).toBe(false);
    expect(transicionDeComercio("RECHAZADO", "rechazar").ok).toBe(false);
    expect(transicionDeComercio("RECHAZADO", "suspender").ok).toBe(false);
    expect(transicionDeComercio("PENDIENTE", "reabrir").ok).toBe(false);
  });

  it("lo que le saca algo al comerciante pide motivo; lo demás, no", () => {
    expect(DECISIONES_DE_COMERCIO.rechazar.pideMotivo).toBe(true);
    expect(DECISIONES_DE_COMERCIO.suspender.pideMotivo).toBe(true);
    expect(DECISIONES_DE_COMERCIO.aprobar.pideMotivo).toBe(false);
    expect(DECISIONES_DE_COMERCIO.reabrir.pideMotivo).toBe(false);
  });

  it("cada decisión queda anotada con su propia acción", () => {
    const acciones = DECISIONES.map(
      (decision) => DECISIONES_DE_COMERCIO[decision].accion,
    );
    expect(new Set(acciones).size).toBe(DECISIONES.length);
    expect(transicionDeComercio("APROBADO", "suspender")).toMatchObject({
      accion: "SUSPENDER_COMERCIO",
    });
  });

  it("cuando no se puede, dice por qué", () => {
    const veredicto = transicionDeComercio("APROBADO", "aprobar");
    expect(veredicto.ok === false && veredicto.motivo.length > 10).toBe(true);
  });
});

describe("decisionesPosibles", () => {
  it("ofrece lo que la tabla permite desde cada estado", () => {
    expect(decisionesPosibles("PENDIENTE")).toEqual(["aprobar", "rechazar"]);
    expect(decisionesPosibles("APROBADO")).toEqual(["suspender"]);
    expect(decisionesPosibles("RECHAZADO")).toEqual(["reabrir"]);
  });
});

function cupon(estado: EstadoCupon, pausadoPorAdmin = false) {
  return { estado, pausadoPorAdmin };
}

describe("puedePausarseDesdeAdmin", () => {
  it("se pausa lo publicado y lo que el comerciante tiene en pausa", () => {
    expect(puedePausarseDesdeAdmin(cupon("PUBLICADO")).ok).toBe(true);
    expect(puedePausarseDesdeAdmin(cupon("PAUSADO")).ok).toBe(true);
  });

  it("un borrador o un finalizado no se pausan", () => {
    expect(puedePausarseDesdeAdmin(cupon("BORRADOR")).ok).toBe(false);
    expect(puedePausarseDesdeAdmin(cupon("FINALIZADO")).ok).toBe(false);
  });

  it("no se pausa dos veces", () => {
    expect(puedePausarseDesdeAdmin(cupon("PAUSADO", true)).ok).toBe(false);
  });
});

describe("puedeLevantarsePausa", () => {
  it("sólo la pausa municipal", () => {
    expect(puedeLevantarsePausa(cupon("PAUSADO", true)).ok).toBe(true);
  });

  it("la pausa del comerciante no la levanta la Municipalidad", () => {
    expect(puedeLevantarsePausa(cupon("PAUSADO")).ok).toBe(false);
  });

  it("sin pausa no hay nada que levantar", () => {
    expect(puedeLevantarsePausa(cupon("PUBLICADO")).ok).toBe(false);
    expect(puedeLevantarsePausa(cupon("BORRADOR")).ok).toBe(false);
  });

  it("un cupón que el comerciante finalizó estando pausado no revive", () => {
    expect(puedeLevantarsePausa(cupon("FINALIZADO", true)).ok).toBe(false);
  });
});
