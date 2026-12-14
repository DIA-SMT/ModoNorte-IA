import type { EstadoComercio, EstadoCupon } from "@prisma/client";
import { describe, expect, it } from "vitest";

import {
  DECISIONES_DE_COMERCIO,
  decisionesPosibles,
  esCuentaFicticia,
  fichaParaQuienMira,
  MOTIVO_SOLO_EJEMPLOS,
  nombreParaQuienMira,
  OCULTO_EN_DEMO,
  puedeDecidirSobre,
  veDatosDelComercio,
  veDatosDeLaPersona,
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

/**
 * Lo que alcanza el administrador de demostración. Quien tiene el enlace de
 * una demostración entra al panel municipal: estas reglas son lo que separa
 * «puede probar el circuito» de «puede sacar del directorio a un comercio real
 * o leer el CUIT de un comerciante».
 */
describe("el administrador de demostración", () => {
  const DEMO = { esDemo: true };
  const REAL = { esDemo: false };

  describe("puedeDecidirSobre", () => {
    it("un administrador de verdad decide sobre cualquier comercio", () => {
      expect(puedeDecidirSobre(REAL, { esEjemplo: false })).toEqual({ ok: true });
      expect(puedeDecidirSobre(REAL, { esEjemplo: true })).toEqual({ ok: true });
    });

    it("el de demostración, sobre los de ejemplo", () => {
      expect(puedeDecidirSobre(DEMO, { esEjemplo: true })).toEqual({ ok: true });
    });

    it("y sobre uno real no, con el motivo dicho", () => {
      expect(puedeDecidirSobre(DEMO, { esEjemplo: false })).toEqual({
        ok: false,
        motivo: MOTIVO_SOLO_EJEMPLOS,
      });
      expect(MOTIVO_SOLO_EJEMPLOS).toBe(
        "No disponible en la demostración: solo se puede decidir sobre locales de ejemplo.",
      );
    });
  });

  describe("esCuentaFicticia", () => {
    it("reconoce las del seed y las de demostración por el dominio .invalid", () => {
      for (const correo of [
        "vecino@ejemplo.invalid",
        "ejemplo-local-12@ejemplo.invalid",
        "demo-vecino@demo.invalid",
        "cidituc-12345678@cidituc.INVALID ",
      ]) {
        expect(esCuentaFicticia(correo)).toBe(true);
      }
    });

    it("y no se confunde con un correo de verdad", () => {
      for (const correo of [
        "maria@gmail.com",
        "alguien@smt.gob.ar",
        "invalid@gmail.com",
        "x@dominio.invalid.com",
        "x@noesinvalid",
        "",
      ]) {
        expect(esCuentaFicticia(correo)).toBe(false);
      }
    });
  });

  describe("lo que puede leer", () => {
    const REAL_PERSONA = { nombre: "María Laura Pérez", email: "maria@gmail.com" };
    const DE_PRUEBA = { nombre: "Vecino de prueba", email: "vecino@ejemplo.invalid" };

    it("un administrador de verdad ve todo", () => {
      expect(veDatosDeLaPersona(REAL, REAL_PERSONA)).toBe(true);
      expect(veDatosDelComercio(REAL, { esEjemplo: false })).toBe(true);
      expect(nombreParaQuienMira(REAL, REAL_PERSONA)).toBe("María Laura Pérez");
    });

    it("el de demostración no ve el nombre de una persona real", () => {
      expect(veDatosDeLaPersona(DEMO, REAL_PERSONA)).toBe(false);
      expect(nombreParaQuienMira(DEMO, REAL_PERSONA)).toBe(OCULTO_EN_DEMO);
      expect(OCULTO_EN_DEMO).toBe("Oculto en la demostración");
    });

    it("sí el de una cuenta ficticia", () => {
      expect(veDatosDeLaPersona(DEMO, DE_PRUEBA)).toBe(true);
      expect(nombreParaQuienMira(DEMO, DE_PRUEBA)).toBe("Vecino de prueba");
    });

    it("de un comercio, lo restringido sólo si es de ejemplo", () => {
      expect(veDatosDelComercio(DEMO, { esEjemplo: true })).toBe(true);
      expect(veDatosDelComercio(DEMO, { esEjemplo: false })).toBe(false);
    });
  });

  describe("fichaParaQuienMira", () => {
    const ficha = (esEjemplo: boolean) => ({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      nombre: "Local 40 · Mercería",
      esEjemplo,
      responsable: "María Laura Pérez",
      cuit: "27123456780",
      usuario: {
        nombre: "María Laura Pérez",
        email: "maria@gmail.com",
        documento: "27123456780",
        rol: "COMERCIANTE",
      },
    });

    it("a un administrador de verdad le llega entera", () => {
      expect(fichaParaQuienMira(REAL, ficha(false))).toEqual({
        ...ficha(false),
        datosOcultos: false,
      });
    });

    it("al de demostración, de un comercio de ejemplo, también", () => {
      expect(fichaParaQuienMira(DEMO, ficha(true))).toEqual({
        ...ficha(true),
        datosOcultos: false,
      });
    });

    it("de un comercio real, sin un solo dato personal", () => {
      const vista = fichaParaQuienMira(DEMO, ficha(false));

      expect(vista.datosOcultos).toBe(true);
      expect(vista.responsable).toBe(OCULTO_EN_DEMO);
      expect(vista.cuit).toBeNull();
      expect(vista.usuario).toEqual({
        nombre: OCULTO_EN_DEMO,
        email: OCULTO_EN_DEMO,
        documento: null,
        rol: "COMERCIANTE",
      });
      // Lo público queda.
      expect(vista.nombre).toBe("Local 40 · Mercería");

      // No es un cartel encima del dato: el dato no está en lo que viaja.
      const viaja = JSON.stringify(vista);
      for (const dato of ["María", "Pérez", "27123456780", "maria@gmail.com"]) {
        expect(viaja).not.toContain(dato);
      }
    });

    it("no modifica la ficha que recibe", () => {
      const original = ficha(false);
      fichaParaQuienMira(DEMO, original);
      expect(original).toEqual(ficha(false));
    });
  });
});
