/**
 * Señales para auditar los Tucus: por dónde empezar a mirar si alguien está
 * fabricando Tucus en lugar de ganarlos.
 *
 * Igual que las de los canjes (`src/lib/senales.ts`), son **reglas fijas, no
 * un modelo**: cuentas que cualquiera puede rehacer a mano sobre la lista de
 * visitas y explicar en una frase. No prueban nada —una vecina que almuerza
 * todos los días en el mismo puesto también las dispara—; dicen qué mirar
 * primero. En pantalla van como «para revisar».
 *
 * El caso que motivó esto: el dueño de un local le suma visitas, todos los
 * días, a amigos que no compraron nada, o dos dueños se suman visitas entre
 * ellos, y después esos Tucus se gastan en cupones de otros locales.
 *
 * Es lógica pura. Las visitas anuladas (por el local o por la Municipalidad)
 * no cuentan: esos Tucus ya no existen.
 */

/** Lo que hace falta de cada visita. */
export interface VisitaParaSenales {
  usuarioId: string;
  comercioId: string;
  creadoEn: Date;
  anulada: boolean;
}

function vigentes(visitas: readonly VisitaParaSenales[]): VisitaParaSenales[] {
  return visitas.filter((visita) => !visita.anulada);
}

// --------------------------------------------------------------------------
// Un vecino que suma casi siempre en el mismo local
// --------------------------------------------------------------------------

/** Visitas de una misma persona en un mismo local, dentro del período que se
 *  mira (30 días), que llaman la atención: diez o más. */
export const MINIMO_DE_VISITAS_FRECUENTES = 10;

export interface VecinoFrecuente {
  usuarioId: string;
  comercioId: string;
  /** Visitas en este local en el período. */
  cantidad: number;
  /** Qué parte de todas sus visitas del período fueron en este local, de 0 a 1. */
  proporcion: number;
}

/**
 * Los pares vecino–local con `minimo` o más visitas, de más a menos.
 *
 * La proporción ayuda a leerlo: quien suma diez veces en un local y cuarenta
 * en otros recorre el Mercado; quien suma diez veces en uno y en ningún otro,
 * puede ser un cliente fiel… o un amigo del dueño.
 */
export function vecinosFrecuentes(
  visitas: readonly VisitaParaSenales[],
  { minimo = MINIMO_DE_VISITAS_FRECUENTES }: { minimo?: number } = {},
): VecinoFrecuente[] {
  const porPar = new Map<string, VecinoFrecuente>();
  const porVecino = new Map<string, number>();

  for (const visita of vigentes(visitas)) {
    porVecino.set(visita.usuarioId, (porVecino.get(visita.usuarioId) ?? 0) + 1);
    const clave = `${visita.usuarioId}|${visita.comercioId}`;
    const par = porPar.get(clave);
    if (par) par.cantidad += 1;
    else {
      porPar.set(clave, {
        usuarioId: visita.usuarioId,
        comercioId: visita.comercioId,
        cantidad: 1,
        proporcion: 0,
      });
    }
  }

  return [...porPar.values()]
    .filter((par) => par.cantidad >= minimo)
    .map((par) => ({ ...par, proporcion: par.cantidad / (porVecino.get(par.usuarioId) ?? 1) }))
    .sort((a, b) => b.cantidad - a.cantidad || b.proporcion - a.proporcion);
}

// --------------------------------------------------------------------------
// Dueños de locales que se suman visitas entre ellos
// --------------------------------------------------------------------------

/** Visitas en cada sentido para que un cruce llame la atención: dos o más. */
export const MINIMO_DE_VISITAS_CRUZADAS = 2;

export interface VisitasCruzadas {
  /** Un local y cuántas visitas sumó su dueño en el otro. */
  uno: { comercioId: string; visitasDelDuenioEnElOtro: number };
  otro: { comercioId: string; visitasDelDuenioEnElOtro: number };
}

/**
 * Los pares de locales cuyos dueños se sumaron visitas mutuamente: el de A en
 * B y el de B en A, cada uno `minimo` o más veces.
 *
 * Que un comerciante sume como vecino en otro local es normal; que los dos se
 * devuelvan el favor, una y otra vez, es lo que se mira.
 *
 * `duenios` es el dueño de cada local (`Comercio.usuarioId`).
 */
export function visitasCruzadas(
  visitas: readonly VisitaParaSenales[],
  duenios: ReadonlyMap<string, string>,
  { minimo = MINIMO_DE_VISITAS_CRUZADAS }: { minimo?: number } = {},
): VisitasCruzadas[] {
  // De qué local es dueño cada cuenta.
  const localDe = new Map<string, string>();
  for (const [comercioId, usuarioId] of duenios) localDe.set(usuarioId, comercioId);

  // Cuántas veces el dueño del local A sumó en el local B.
  const entre = new Map<string, number>();
  for (const visita of vigentes(visitas)) {
    const suyo = localDe.get(visita.usuarioId);
    if (!suyo || suyo === visita.comercioId) continue;
    const clave = `${suyo}|${visita.comercioId}`;
    entre.set(clave, (entre.get(clave) ?? 0) + 1);
  }

  const casos: VisitasCruzadas[] = [];
  for (const [clave, ida] of entre) {
    const [a, b] = clave.split("|") as [string, string];
    // Cada par una sola vez: desde el de id menor.
    if (a > b) continue;
    const vuelta = entre.get(`${b}|${a}`) ?? 0;
    if (ida >= minimo && vuelta >= minimo) {
      casos.push({
        uno: { comercioId: a, visitasDelDuenioEnElOtro: ida },
        otro: { comercioId: b, visitasDelDuenioEnElOtro: vuelta },
      });
    }
  }

  return casos.sort(
    (x, y) =>
      y.uno.visitasDelDuenioEnElOtro + y.otro.visitasDelDuenioEnElOtro -
      (x.uno.visitasDelDuenioEnElOtro + x.otro.visitasDelDuenioEnElOtro),
  );
}

// --------------------------------------------------------------------------
// Ráfagas: muchas visitas en pocos minutos en un mismo local
// --------------------------------------------------------------------------

/** Diez o más visitas en quince minutos en un mismo local. Un puesto del
 *  Mercado atiende de a uno: diez QR distintos en un cuarto de hora es mucho. */
export const MINIMO_DE_RAFAGA = 10;
export const VENTANA_DE_RAFAGA = 15 * 60 * 1000;

export interface Rafaga {
  comercioId: string;
  cantidad: number;
  desde: Date;
  hasta: Date;
}

/**
 * Los locales con `minimo` o más visitas dentro de alguna ventana deslizante
 * de `ventanaMs`. De cada local se informa su peor ventana, una sola vez.
 */
export function rafagas(
  visitas: readonly VisitaParaSenales[],
  {
    minimo = MINIMO_DE_RAFAGA,
    ventanaMs = VENTANA_DE_RAFAGA,
  }: { minimo?: number; ventanaMs?: number } = {},
): Rafaga[] {
  const porLocal = new Map<string, number[]>();
  for (const visita of vigentes(visitas)) {
    const lista = porLocal.get(visita.comercioId) ?? [];
    lista.push(visita.creadoEn.getTime());
    porLocal.set(visita.comercioId, lista);
  }

  const casos: Rafaga[] = [];
  for (const [comercioId, tiempos] of porLocal) {
    tiempos.sort((a, b) => a - b);
    let peor: Rafaga | null = null;
    let inicio = 0;
    for (let fin = 0; fin < tiempos.length; fin++) {
      while (tiempos[fin]! - tiempos[inicio]! > ventanaMs) inicio++;
      const cantidad = fin - inicio + 1;
      if (cantidad >= minimo && (!peor || cantidad > peor.cantidad)) {
        peor = {
          comercioId,
          cantidad,
          desde: new Date(tiempos[inicio]!),
          hasta: new Date(tiempos[fin]!),
        };
      }
    }
    if (peor) casos.push(peor);
  }

  return casos.sort((a, b) => b.cantidad - a.cantidad);
}

// --------------------------------------------------------------------------
// El resumen de cada local
// --------------------------------------------------------------------------

/** Desde cuántas visitas en el período un vecino cuenta como «de siempre». */
export const VISITAS_PARA_REPETIDOR = 5;

export interface ResumenDeLocal {
  comercioId: string;
  /** Visitas vigentes en el período. */
  visitas: number;
  /** Las que se anularon (por el local o por la Municipalidad). */
  anuladas: number;
  /** Personas distintas con visitas vigentes. */
  vecinos: number;
  /** De ésas, cuántas sumaron `VISITAS_PARA_REPETIDOR` o más veces. */
  repetidores: number;
}

/**
 * Cuántas visitas sumó cada local, a cuántas personas distintas y cuántas se
 * repiten. Un local con muchas visitas y pocos vecinos distintos es el patrón
 * de «siempre los mismos». De más visitas a menos.
 */
export function resumenPorLocal(
  visitas: readonly VisitaParaSenales[],
): ResumenDeLocal[] {
  const porLocal = new Map<string, { anuladas: number; porVecino: Map<string, number> }>();

  for (const visita of visitas) {
    const local = porLocal.get(visita.comercioId) ?? {
      anuladas: 0,
      porVecino: new Map<string, number>(),
    };
    if (visita.anulada) local.anuladas += 1;
    else local.porVecino.set(visita.usuarioId, (local.porVecino.get(visita.usuarioId) ?? 0) + 1);
    porLocal.set(visita.comercioId, local);
  }

  return [...porLocal.entries()]
    .map(([comercioId, { anuladas, porVecino }]) => {
      let total = 0;
      let repetidores = 0;
      for (const cantidad of porVecino.values()) {
        total += cantidad;
        if (cantidad >= VISITAS_PARA_REPETIDOR) repetidores += 1;
      }
      return { comercioId, visitas: total, anuladas, vecinos: porVecino.size, repetidores };
    })
    .sort((a, b) => b.visitas - a.visitas);
}
