import { randomBytes, randomInt } from "node:crypto";

import type {
  EstadoCanje,
  EstadoComercio,
  EstadoCupon,
  Rol,
} from "@prisma/client";

import {
  estadoPublicoDelCupon,
  type CuponParaEstado,
  type EstadoPublicoCupon,
} from "@/lib/cupones";

/**
 * Las reglas del canje: quién puede pedir un código, quién puede confirmarlo y
 * hasta cuándo se puede deshacer.
 *
 * El recorrido es el del documento municipal: «QR único y temporal →
 * confirmación → acreditación o canje». El vecino pide un código (acá,
 * «emitir»), lo muestra en el local, y el comerciante lo confirma. Recién ahí
 * se consume un cupo: **emitir no reserva nada**.
 *
 * Es lógica pura —entran datos y un instante, sale un veredicto— y es **la**
 * regla: las pantallas la usan para decidir qué mostrar y las Server Actions
 * (src/actions/canjes.ts) la vuelven a aplicar antes de escribir. Lo que
 * impide las carreras no está acá sino en la transacción de
 * `registrarConfirmacion` (src/lib/canjes-datos.ts); esto es lo que explica,
 * con palabras, por qué algo no se puede.
 *
 * De Prisma sólo se importan tipos. `node:crypto` se usa para generar los
 * códigos, así que este archivo es de servidor: un componente de cliente no
 * tiene que importarlo.
 */

// --------------------------------------------------------------------------
// Tiempos
// --------------------------------------------------------------------------

/**
 * Cuánto vale un código desde que se lo pide: diez minutos, en milisegundos.
 *
 * Es el tiempo de pararse frente al mostrador, no el de guardarse el cupón
 * para otro día. Corto a propósito: una captura de pantalla del QR que se
 * reenvía por WhatsApp deja de servir enseguida, y un código corto de seis
 * caracteres tiene pocos minutos para que alguien lo adivine. Si vence, pedir
 * otro es un toque y no cuesta nada, porque emitir no reserva cupo.
 */
export const DURACION_DEL_QR = 10 * 60 * 1000;

/**
 * Hasta cuándo el comercio puede anular un canje que confirmó: 24 horas.
 *
 * Alcanza para corregir un error de mostrador —se confirmó el cupón
 * equivocado, el vecino se arrepintió— y no para reescribir el historial del
 * mes: pasado ese plazo, el registro de lo que se entregó queda como está.
 */
export const PLAZO_DE_ANULACION = 24 * 60 * 60 * 1000;

/** Cuándo vence un código pedido en `ahora`. */
export function vencimientoDelCodigo(ahora: Date): Date {
  return new Date(ahora.getTime() + DURACION_DEL_QR);
}

// --------------------------------------------------------------------------
// Estado
// --------------------------------------------------------------------------

/** Lo que hace falta saber de un canje para decidir. */
export interface CanjeParaReglas {
  estado: EstadoCanje;
  expiraEn: Date;
}

/**
 * El estado de un canje en un instante dado.
 *
 * El vencimiento es **perezoso**: nadie pasa a marcar VENCIDO los códigos que
 * nadie usó, así que la base puede seguir diciendo EMITIDO de uno que venció
 * hace una semana. Lo que vale es la fecha. Todo lo que muestre o decida sobre
 * un canje pasa por acá en vez de leer la columna a secas; no hay un cron del
 * que dependa que un código viejo deje de servir.
 *
 * El borde está del lado de «vencido» (`<=`), igual que el `expiraEn > ahora`
 * de la escritura.
 */
export function estadoEfectivoDelCanje(
  canje: CanjeParaReglas,
  ahora: Date,
): EstadoCanje {
  if (canje.estado === "EMITIDO" && canje.expiraEn.getTime() <= ahora.getTime()) {
    return "VENCIDO";
  }
  return canje.estado;
}

/** ¿Es un código que todavía se puede mostrar en el mostrador? */
export function estaVigente(canje: CanjeParaReglas, ahora: Date): boolean {
  return estadoEfectivoDelCanje(canje, ahora) === "EMITIDO";
}

// --------------------------------------------------------------------------
// Emitir
// --------------------------------------------------------------------------

/**
 * Por qué alguien no puede pedir un código.
 *
 *  · `es-admin`         → el personal municipal no participa de los canjes.
 *  · `local-propio`     → el dueño no se canjea su propio cupón: el contador de
 *                         canjes de un local tiene que decir cuánta gente vino.
 *  · `no-a-la-vista`    → el cupón no se puede pedir ahora; `estadoDelCupon`
 *                         dice cuál de los motivos de `estadoPublicoDelCupon`.
 *  · `limite-alcanzado` → ya lo canjeó las veces que el cupón permite.
 *  · `sin-tucus`        → el cupón cuesta Tucus del local y no le alcanzan.
 */
export type MotivoDeNoEmitir =
  "es-admin" | "local-propio" | "no-a-la-vista" | "limite-alcanzado" | "sin-tucus";

export type VeredictoDeEmision<Canje> =
  | {
      ok: true;
      /**
       * El código vigente que la persona ya tiene para este cupón, si tiene
       * uno. Cuando viene, no se crea otro: se le muestra ése.
       */
      reutilizar: Canje | null;
    }
  | {
      ok: false;
      motivo: MotivoDeNoEmitir;
      /** Sólo con `no-a-la-vista`. */
      estadoDelCupon?: Exclude<EstadoPublicoCupon, "vigente">;
      /** Sólo con `sin-tucus`: cuántos le faltan. */
      faltan?: number;
    };

/** El cupón, con lo que hace falta para emitir. */
export type CuponParaEmitir = Omit<CuponParaEstado, "estadoDelComercio"> & {
  limitePorUsuario: number;
  /** El precio en Tucus del local. Nulo o ausente: es un regalo. */
  tucusPorCanje?: number | null;
};

/** Cuántos Tucus le faltan para un cupón; 0 si le alcanzan o si es un regalo. */
export function tucusQueFaltan(precio: number | null | undefined, saldo: number): number {
  if (!precio) return 0;
  return Math.max(0, precio - saldo);
}

/**
 * ¿Puede esta persona pedir un código para este cupón?
 *
 * El orden va de quién es a qué pide. Primero las dos cosas que no dependen
 * del cupón (rol y local propio), después si el cupón está a la vista —con la
 * misma regla que el listado público— y al final el límite por persona.
 *
 * Para el límite cuentan **los CANJEADO**: un código que venció sin usarse o un
 * canje anulado no le gastan el cupón a nadie. Un EMITIDO vigente tampoco
 * suma: se reutiliza. Así una persona tiene, como mucho, un código vivo por
 * cupón, y pedirlo dos veces muestra el mismo.
 *
 * Con el límite alcanzado no se emite aunque quede un código vigente dando
 * vueltas: confirmarlo fallaría igual.
 */
export function puedeEmitir<Canje extends CanjeParaReglas>({
  cupon,
  comercio,
  usuario,
  canjesDelUsuario,
  saldoEnLocal = 0,
  ahora,
}: {
  cupon: CuponParaEmitir;
  /** El comercio del cupón. */
  comercio: { estado: EstadoComercio; usuarioId: string };
  usuario: { id: string; rol: Rol };
  /** Los canjes de esa persona **para ese cupón**, en cualquier estado. */
  canjesDelUsuario: readonly Canje[];
  /** Los Tucus de esa persona en el local del cupón. Sólo importa si tiene precio. */
  saldoEnLocal?: number;
  ahora: Date;
}): VeredictoDeEmision<Canje> {
  if (usuario.rol === "ADMIN") return { ok: false, motivo: "es-admin" };

  if (comercio.usuarioId === usuario.id) {
    return { ok: false, motivo: "local-propio" };
  }

  const estadoDelCupon = estadoPublicoDelCupon(
    { ...cupon, estadoDelComercio: comercio.estado },
    ahora,
  );
  if (estadoDelCupon !== "vigente") {
    return { ok: false, motivo: "no-a-la-vista", estadoDelCupon };
  }

  const canjeados = canjesDelUsuario.filter(
    (canje) => canje.estado === "CANJEADO",
  ).length;
  if (canjeados >= cupon.limitePorUsuario) {
    return { ok: false, motivo: "limite-alcanzado" };
  }

  // Se mira al pedir para no darle un código que el mostrador va a rechazar;
  // lo que cobra es la confirmación, que vuelve a mirar el saldo.
  const faltan = tucusQueFaltan(cupon.tucusPorCanje, saldoEnLocal);
  if (faltan > 0) return { ok: false, motivo: "sin-tucus", faltan };

  // Si hubiera más de uno vigente —no debería—, el que más dura.
  const vigentes = canjesDelUsuario
    .filter((canje) => estaVigente(canje, ahora))
    .sort((a, b) => b.expiraEn.getTime() - a.expiraEn.getTime());

  return { ok: true, reutilizar: vigentes[0] ?? null };
}

/** El motivo de no poder pedir un cupón, dicho para el vecino. */
export function textoDeNoEmitir(
  veredicto: Extract<VeredictoDeEmision<unknown>, { ok: false }>,
  limitePorUsuario: number,
): { titulo: string; texto: string } {
  switch (veredicto.motivo) {
    case "es-admin":
      return {
        titulo: "Las cuentas municipales no piden cupones",
        texto:
          "Entraste con una cuenta de la administración, que no participa de los canjes.",
      };
    case "local-propio":
      return {
        titulo: "Este cupón es de tu local",
        texto:
          "No podés pedir un cupón de tu propio local. Para confirmar el de un vecino, andá a «Canjear» en tu panel.",
      };
    case "sin-tucus":
      return {
        titulo: "Todavía no te alcanzan los Tucus",
        texto:
          veredicto.faltan !== undefined
            ? `Te faltan ${veredicto.faltan} Tucus de este local. Los juntás con tus compras y visitas ahí.`
            : "Juntá más Tucus de este local con tus compras y visitas ahí.",
      };
    case "limite-alcanzado":
      return {
        titulo: "Ya usaste este cupón",
        texto:
          limitePorUsuario === 1
            ? "Es uno por persona y ya lo canjeaste."
            : `Se puede canjear hasta ${limitePorUsuario} veces por persona y ya llegaste a ese límite.`,
      };
    case "no-a-la-vista":
      switch (veredicto.estadoDelCupon) {
        case "agotado":
          return {
            titulo: "Se agotaron los cupos",
            texto: "Ya se canjearon todos los que había disponibles.",
          };
        case "vencido":
          return {
            titulo: "Este beneficio ya venció",
            texto: "Terminó su vigencia y ya no se puede pedir.",
          };
        case "todavia-no":
          return {
            titulo: "Todavía no empezó",
            texto: "Este beneficio todavía no se puede pedir.",
          };
        case "pausado":
          return {
            titulo: "Está en pausa",
            texto:
              "Por ahora no se puede pedir. Puede volver a estar disponible más adelante.",
          };
        default:
          return {
            titulo: "Este beneficio ya no está disponible",
            texto: "El local lo dio de baja o dejó de estar publicado.",
          };
      }
  }
}

// --------------------------------------------------------------------------
// Confirmar
// --------------------------------------------------------------------------

/**
 * Por qué un comercio no puede confirmar un canje.
 *
 * `ajeno` no se le dice nunca a nadie con esas palabras: en pantalla es «no
 * encontramos ese código», lo mismo que uno que no existe. Ver
 * `textoDeNoConfirmar`.
 */
export type MotivoDeNoConfirmar =
  | "ajeno"
  | "propio"
  | "ya-canjeado"
  | "vencido"
  | "anulado"
  | "comercio-no-aprobado"
  | "cupon-pausado"
  | "cupon-finalizado"
  | "cupon-todavia-no"
  | "cupon-vencido"
  | "cupo-agotado"
  | "limite-alcanzado"
  | "sin-tucus";

export type VeredictoDeConfirmacion =
  { ok: true } | { ok: false; motivo: MotivoDeNoConfirmar };

function noConfirmar(motivo: MotivoDeNoConfirmar): VeredictoDeConfirmacion {
  return { ok: false, motivo };
}

/**
 * ¿Puede este comercio confirmar este canje?
 *
 * El orden: primero de quién es (un código de otro local ni siquiera merece un
 * motivo), después el código en sí —ya usado, anulado, vencido— y recién
 * después el cupón, que puede haber cambiado desde que el vecino pidió el
 * código: pausado, finalizado, fuera de vigencia, sin cupo. El cupo se mira
 * acá, al confirmar, porque emitir no lo reservó.
 *
 * `canjeadosDelVecino` es opcional: si se lo pasa, se avisa de antemano que el
 * vecino ya llegó a su límite (pidió dos códigos y ya usó uno). La transacción
 * lo verifica igual.
 */
export function puedeConfirmar({
  canje,
  cupon,
  comercio,
  comercioDelQueConfirma,
  usuarioQueConfirmaId,
  canjeadosDelVecino,
  saldoDelVecino,
  ahora,
}: {
  canje: CanjeParaReglas & { usuarioId?: string; tucusPorCanje?: number | null };
  cupon: CuponParaEmitir;
  /** El comercio del cupón. */
  comercio: { id: string; estado: EstadoComercio };
  /** El comercio de quien está en el mostrador, sacado de su sesión. */
  comercioDelQueConfirma: { id: string };
  usuarioQueConfirmaId?: string;
  canjeadosDelVecino?: number;
  /** Los Tucus del vecino en el local. Si se pasa y el canje tiene precio,
   *  se avisa de antemano que no le alcanzan; la transacción lo verifica igual. */
  saldoDelVecino?: number;
  ahora: Date;
}): VeredictoDeConfirmacion {
  if (comercio.id !== comercioDelQueConfirma.id) return noConfirmar("ajeno");

  // No debería existir —el dueño no puede pedir un cupón de su local—, pero si
  // existiera no se lo confirma a sí mismo.
  if (
    usuarioQueConfirmaId !== undefined &&
    canje.usuarioId === usuarioQueConfirmaId
  ) {
    return noConfirmar("propio");
  }

  const estado = estadoEfectivoDelCanje(canje, ahora);
  if (estado === "CANJEADO") return noConfirmar("ya-canjeado");
  if (estado === "ANULADO") return noConfirmar("anulado");
  if (estado === "VENCIDO") return noConfirmar("vencido");

  if (comercio.estado !== "APROBADO") return noConfirmar("comercio-no-aprobado");

  const motivoDelCupon = motivoPorElCupon(cupon.estado, estadoPublicoDelCupon(cupon, ahora));
  if (motivoDelCupon) return noConfirmar(motivoDelCupon);

  if (
    canjeadosDelVecino !== undefined &&
    canjeadosDelVecino >= cupon.limitePorUsuario
  ) {
    return noConfirmar("limite-alcanzado");
  }

  if (saldoDelVecino !== undefined && tucusQueFaltan(canje.tucusPorCanje, saldoDelVecino) > 0) {
    return noConfirmar("sin-tucus");
  }

  return { ok: true };
}

function motivoPorElCupon(
  estado: EstadoCupon,
  publico: EstadoPublicoCupon,
): MotivoDeNoConfirmar | null {
  switch (publico) {
    case "vigente":
      return null;
    case "pausado":
      return "cupon-pausado";
    case "todavia-no":
      return "cupon-todavia-no";
    case "vencido":
      return "cupon-vencido";
    case "agotado":
      return "cupo-agotado";
    case "no-publicado":
      // Borrador o finalizado. A borrador no se vuelve, así que un cupón con
      // códigos emitidos que no está publicado ni pausado está finalizado.
      return estado === "PAUSADO" ? "cupon-pausado" : "cupon-finalizado";
  }
}

/** El texto de «no encontramos», igual para un código ajeno y uno inexistente. */
export const CODIGO_NO_ENCONTRADO = {
  titulo: "No encontramos ese código",
  texto:
    "Revisá que esté bien escrito y que sea de un cupón de tu local. Si ya venció, pedile al vecino que genere otro desde su celular.",
} as const;

/** El motivo de no poder confirmar, dicho para quien está en el mostrador. */
export function textoDeNoConfirmar(motivo: MotivoDeNoConfirmar): {
  titulo: string;
  texto: string;
} {
  switch (motivo) {
    case "ajeno":
    case "propio":
      return CODIGO_NO_ENCONTRADO;
    case "ya-canjeado":
      return {
        titulo: "Este código ya se usó",
        texto: "Cada código sirve una sola vez, y éste ya fue canjeado.",
      };
    case "vencido":
      return {
        titulo: "Este código venció",
        texto:
          "Los códigos duran 10 minutos. Pedile al vecino que toque «Generar otro» en su celular.",
      };
    case "anulado":
      return {
        titulo: "Este código fue anulado",
        texto: "Ya no se puede usar. El vecino puede pedir uno nuevo.",
      };
    case "comercio-no-aprobado":
      return {
        titulo: "Tu local no está aprobado",
        texto:
          "Sólo los locales con el alta aprobada por la Municipalidad pueden confirmar canjes.",
      };
    case "cupon-pausado":
      return {
        titulo: "El cupón está en pausa",
        texto: "Mientras esté pausado no se puede canjear.",
      };
    case "cupon-finalizado":
      return {
        titulo: "El cupón está finalizado",
        texto: "Ya no se puede canjear.",
      };
    case "cupon-todavia-no":
      return {
        titulo: "El cupón todavía no empezó",
        texto: "Se va a poder canjear cuando comience su vigencia.",
      };
    case "cupon-vencido":
      return {
        titulo: "El cupón ya venció",
        texto: "Terminó su vigencia y ya no se puede canjear.",
      };
    case "cupo-agotado":
      return {
        titulo: "Cupo agotado",
        texto:
          "Ya se canjearon todos los cupos de este cupón. Este código no se usó.",
      };
    case "sin-tucus":
      return {
        titulo: "Al vecino no le alcanzan los Tucus",
        texto:
          "Este cupón se paga con Tucus de tu local y el saldo del vecino ya no llega. Este código no se usó y no se le descontó nada.",
      };
    case "limite-alcanzado":
      return {
        titulo: "El vecino ya usó este cupón",
        texto:
          "Llegó a la cantidad de veces que el cupón permite por persona. Este código no se usó.",
      };
  }
}

// --------------------------------------------------------------------------
// Anular
// --------------------------------------------------------------------------

export type VeredictoDeAnulacion =
  { ok: true } | { ok: false; motivo: "no-canjeado" | "fuera-de-plazo" };

/**
 * ¿Se puede anular este canje?
 *
 * Sólo uno CANJEADO —un código sin usar no hay nada que anular: vence solo— y
 * dentro del plazo desde que se confirmó. El borde queda afuera: a las 24
 * horas justas ya no.
 */
export function puedeAnular(
  canje: { estado: EstadoCanje; canjeadoEn: Date | null },
  ahora: Date,
): VeredictoDeAnulacion {
  if (canje.estado !== "CANJEADO" || canje.canjeadoEn === null) {
    return { ok: false, motivo: "no-canjeado" };
  }
  if (ahora.getTime() - canje.canjeadoEn.getTime() >= PLAZO_DE_ANULACION) {
    return { ok: false, motivo: "fuera-de-plazo" };
  }
  return { ok: true };
}

/**
 * Cuándo se anuló un canje ANULADO.
 *
 * `anuladoEn` se guarda desde la fase E. Las anulaciones anteriores no la
 * tienen, y para ésas lo más cercano es `actualizadoEn`, que es lo que se
 * mostraba antes: puede haberse movido con una escritura posterior, pero es
 * mejor que no decir nada.
 */
export function momentoDeAnulacion(canje: {
  anuladoEn: Date | null;
  actualizadoEn: Date;
}): Date {
  return canje.anuladoEn ?? canje.actualizadoEn;
}

// --------------------------------------------------------------------------
// Códigos
// --------------------------------------------------------------------------

/**
 * El código largo, el que viaja adentro del QR: 32 bytes al azar en base64url
 * (43 caracteres, 256 bits). No se puede adivinar ni recorrer, y es seguro en
 * una URL sin escapar nada.
 */
export function generarCodigo(): string {
  return randomBytes(32).toString("base64url");
}

const FORMA_DE_CODIGO = /^[A-Za-z0-9_-]{43}$/;

/** ¿Tiene la forma de un código largo? Para lo que llega por la URL. */
export function esCodigo(valor: unknown): valor is string {
  return typeof valor === "string" && FORMA_DE_CODIGO.test(valor);
}

/**
 * Las letras y números del código corto: 27 caracteres que no se confunden
 * entre sí al leerlos de una pantalla o al dictarlos.
 *
 * No están el 0 ni la O, ni el 1, la I y la L: de cada uno de esos grupos no
 * queda ninguno, así que no hay cuál elegir. De los pares que se parecen menos
 * queda uno solo —el 5 y no la S, el 2 y no la Z, el 8 y no la B, la V y no la
 * U— y `normalizarCodigoCorto` lleva el otro al que quedó: quien lee «5» y
 * tipea «S» igual acierta.
 */
export const ALFABETO_DEL_CODIGO_CORTO = "ACDEFGHJKMNPQRTVWXY23456789";

export const LARGO_DEL_CODIGO_CORTO = 6;

/** Lo que se tipea por lo que se quiso tipear. */
const PARECIDOS: Readonly<Record<string, string>> = {
  S: "5",
  Z: "2",
  B: "8",
  U: "V",
};

/**
 * Un código corto nuevo: seis caracteres del alfabeto, en mayúsculas.
 *
 * Son 27⁶ ≈ 387 millones de combinaciones. No alcanza para que el código
 * identifique un canje por sí solo —por eso sólo se busca entre los códigos
 * vigentes del propio local, y con un tope de intentos—, pero sí para que
 * adivinar uno en los diez minutos que dura sea una lotería.
 *
 * `randomInt` y no `Math.random`: reparte parejo y no es predecible.
 */
export function generarCodigoCorto(): string {
  let codigo = "";
  for (let i = 0; i < LARGO_DEL_CODIGO_CORTO; i++) {
    codigo += ALFABETO_DEL_CODIGO_CORTO.charAt(
      randomInt(ALFABETO_DEL_CODIGO_CORTO.length),
    );
  }
  return codigo;
}

/** Más que esto no es alguien tipeando seis caracteres con un guion. */
const LARGO_MAXIMO_TIPEADO = 24;

/**
 * Lo que tipeó el comerciante, llevado a la forma en que se guarda; `null` si
 * no puede ser un código.
 *
 * Saca espacios, guiones y puntos —se muestra como `ABC-DEF` y cada quien lo
 * copia como le sale—, pasa a mayúsculas y cambia los parecidos. Lo que quede
 * tiene que ser exactamente seis caracteres del alfabeto: un 0, una O o una L
 * no se «corrigen» a nada, porque no hay cuál era.
 */
export function normalizarCodigoCorto(valor: unknown): string | null {
  if (typeof valor !== "string" || valor.length > LARGO_MAXIMO_TIPEADO) {
    return null;
  }

  let codigo = "";
  for (const caracter of valor.toUpperCase().replace(/[\s.\-–—_]/g, "")) {
    codigo += PARECIDOS[caracter] ?? caracter;
  }

  if (codigo.length !== LARGO_DEL_CODIGO_CORTO) return null;
  for (const caracter of codigo) {
    if (!ALFABETO_DEL_CODIGO_CORTO.includes(caracter)) return null;
  }

  return codigo;
}

/** `ABCDEF` → `ABC-DEF`, que es como se muestra y se dicta. */
export function formatearCodigoCorto(codigo: string): string {
  const mitad = Math.ceil(codigo.length / 2);
  return `${codigo.slice(0, mitad)}-${codigo.slice(mitad)}`;
}

// --------------------------------------------------------------------------
// Lo que se muestra del vecino
// --------------------------------------------------------------------------

/**
 * El nombre de pila, que es lo único que el comercio ve de un vecino.
 *
 * «María Laura Pérez» → «María». Alcanza para que en el mostrador se diga «¿sos
 * María?» y no entrega el apellido, el correo ni el documento de nadie a cada
 * local donde canjea.
 */
export function nombreDePila(nombre: string): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? "";
  return primero.slice(0, 30) || "Vecino";
}
