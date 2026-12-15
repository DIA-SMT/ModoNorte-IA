import { describe, expect, it } from "vitest";

import {
  rafagas,
  resumenPorLocal,
  vecinosFrecuentes,
  visitasCruzadas,
  MINIMO_DE_RAFAGA,
  MINIMO_DE_VISITAS_FRECUENTES,
  VISITAS_PARA_REPETIDOR,
  type VisitaParaSenales,
} from "@/lib/tucus-senales";

const DIA = 24 * 60 * 60 * 1000;
const MINUTO = 60 * 1000;
const INICIO = new Date("2026-12-01T15:00:00.000Z").getTime();

function visita(
  usuarioId: string,
  comercioId: string,
  desplazamiento: number,
  anulada = false,
): VisitaParaSenales {
  return { usuarioId, comercioId, creadoEn: new Date(INICIO + desplazamiento), anulada };
}

/** `n` visitas de una persona en un local, una por día. */
function diarias(usuarioId: string, comercioId: string, n: number): VisitaParaSenales[] {
  return Array.from({ length: n }, (_, i) => visita(usuarioId, comercioId, i * DIA));
}

describe("un vecino que suma casi siempre en el mismo local", () => {
  it(`aparece desde ${MINIMO_DE_VISITAS_FRECUENTES} visitas, con su proporción`, () => {
    const lista = [
      ...diarias("amigo", "pizzeria", MINIMO_DE_VISITAS_FRECUENTES),
      ...diarias("clienta", "pizzeria", MINIMO_DE_VISITAS_FRECUENTES - 1),
    ];
    expect(vecinosFrecuentes(lista)).toEqual([
      { usuarioId: "amigo", comercioId: "pizzeria", cantidad: 10, proporcion: 1 },
    ]);
  });

  it("la proporción baja si también recorre otros locales", () => {
    const lista = [...diarias("vecina", "pizzeria", 10), ...diarias("vecina", "carniceria", 30)];
    const [caso] = vecinosFrecuentes(lista);
    expect(caso).toMatchObject({ comercioId: "carniceria", cantidad: 30, proporcion: 0.75 });
  });

  it("las visitas anuladas no cuentan", () => {
    const lista = diarias("amigo", "pizzeria", 10).map((v, i) => ({ ...v, anulada: i === 0 }));
    expect(vecinosFrecuentes(lista)).toEqual([]);
  });
});

describe("dueños que se suman visitas entre ellos", () => {
  const duenios = new Map([
    ["pizzeria", "duenio-pizzeria"],
    ["carniceria", "duenio-carniceria"],
    ["verduleria", "duenio-verduleria"],
  ]);

  it("aparece cuando los dos se devuelven el favor", () => {
    const lista = [
      ...diarias("duenio-pizzeria", "carniceria", 3),
      ...diarias("duenio-carniceria", "pizzeria", 2),
    ];
    expect(visitasCruzadas(lista, duenios)).toEqual([
      {
        uno: { comercioId: "carniceria", visitasDelDuenioEnElOtro: 2 },
        otro: { comercioId: "pizzeria", visitasDelDuenioEnElOtro: 3 },
      },
    ]);
  });

  it("un comerciante que sólo compra en otro local no es un cruce", () => {
    const lista = diarias("duenio-pizzeria", "verduleria", 20);
    expect(visitasCruzadas(lista, duenios)).toEqual([]);
  });

  it("vecinos comunes no cuentan como dueños", () => {
    const lista = [...diarias("vecina", "pizzeria", 5), ...diarias("vecina", "carniceria", 5)];
    expect(visitasCruzadas(lista, duenios)).toEqual([]);
  });
});

describe("ráfagas de visitas", () => {
  it(`aparece con ${MINIMO_DE_RAFAGA} visitas en quince minutos`, () => {
    const lista = Array.from({ length: MINIMO_DE_RAFAGA }, (_, i) =>
      visita(`v${i}`, "pizzeria", i * MINUTO),
    );
    expect(rafagas(lista)).toEqual([
      {
        comercioId: "pizzeria",
        cantidad: 10,
        desde: new Date(INICIO),
        hasta: new Date(INICIO + 9 * MINUTO),
      },
    ]);
  });

  it("las mismas visitas repartidas en la mañana no", () => {
    const lista = Array.from({ length: 20 }, (_, i) => visita(`v${i}`, "pizzeria", i * 10 * MINUTO));
    expect(rafagas(lista)).toEqual([]);
  });
});

describe("el resumen de cada local", () => {
  it("cuenta visitas, anuladas, vecinos distintos y repetidores", () => {
    const lista = [
      ...diarias("amigo", "pizzeria", VISITAS_PARA_REPETIDOR),
      visita("vecina", "pizzeria", 0),
      visita("otra", "pizzeria", 0, true),
      visita("vecina", "carniceria", 0),
    ];
    expect(resumenPorLocal(lista)).toEqual([
      { comercioId: "pizzeria", visitas: 6, anuladas: 1, vecinos: 2, repetidores: 1 },
      { comercioId: "carniceria", visitas: 1, anuladas: 0, vecinos: 1, repetidores: 0 },
    ]);
  });
});
