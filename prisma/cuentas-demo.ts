/**
 * Las cuentas de demostración y sus datos.
 *
 *   npm run db:demo                              dice qué haría, y no toca nada
 *   npm run db:demo -- --si                      crea o repone las cuentas y su local
 *   npm run db:demo -- --reiniciar --si          borra los canjes y los Tucus de demostración
 *   npm run db:demo -- --cerrar-sesiones --si    cierra las sesiones de las tres cuentas
 *   npm run db:demo -- --quitar --si             borra las cuentas y todo lo suyo
 *
 * Sin `--si` ninguna variante escribe: muestra lo que haría. Es a propósito
 * que el modo por defecto sea el que no hace nada: este script está pensado
 * para correr **en producción**.
 *
 * Qué crea (`--si`), siempre lo mismo y las veces que haga falta:
 *
 *  · Tres cuentas **sin contraseña**, una por rol, con correos `.invalid`. No
 *    se puede entrar a ellas con correo y contraseña —no hay contraseña— ni
 *    por CiDiTuc —`.invalid` no se engancha y no tienen documento—. La única
 *    puerta son los accesos de demostración, que vencen solos (ver
 *    `src/lib/demo.ts`). Por eso acá no hay ninguna variable con una clave.
 *  · El local del comerciante, APROBADO y marcado `esEjemplo`, con un cupón
 *    PUBLICADO —sin cupo y con hasta 10 canjes por persona, para probar el
 *    circuito varias veces— y otro en BORRADOR.
 *
 * ⚠️ El local y su cupón publicado **se ven en el sitio**, en `/locales` y
 * `/beneficios`, con el cartel de ejemplo, mientras existan. Que la
 * demostración venza apaga los accesos, no borra estos datos: para eso está
 * `--quitar`.
 *
 * `--si` además **repone**: si probando alguien suspendió el local, finalizó
 * el cupón o le cambió el rol a una cuenta, vuelve a dejarlo como al
 * principio. No toca los canjes (para eso está `--reiniciar`).
 *
 * `--quitar` borra las tres cuentas y lo que es de ellas, y nada más. Ver
 * `quitar` para el detalle, sobre todo lo del registro de actividad.
 *
 * Los correos, nombres y el slug salen de `src/lib/demo-cuentas.ts`, que es
 * la misma definición que usa la aplicación: se importa por ruta relativa
 * (como el seed importa `ejemplos.ts`) y ese archivo no importa nada, así que
 * esto corre bajo `tsx` sin los alias de TypeScript.
 */

import { createHash } from "node:crypto";

import { PrismaClient, type Prisma } from "@prisma/client";

import {
  COMERCIO_DE_DEMO,
  CUENTAS_DE_DEMO,
  ROLES_DE_DEMO,
  type RolDeDemo,
} from "../src/lib/demo-cuentas";

const prisma = new PrismaClient();

type Tx = Prisma.TransactionClient;

/**
 * Cuánto dura el cupón publicado desde el día en que se corre `--si`. Más que
 * los 31 días que puede durar una demostración como mucho, para que el cupón
 * no venza antes que ella.
 */
const DIAS_DE_VIGENCIA = 45;

const CORREOS = ROLES_DE_DEMO.map((rol) => CUENTAS_DE_DEMO[rol].email);

// --------------------------------------------------------------------------
// Utilidades
// --------------------------------------------------------------------------

/**
 * Un UUID que sale siempre igual para la misma clave: es lo que hace
 * idempotente al script (el mismo cupón tiene el mismo id en cada corrida).
 * La misma función que el seed, con otro prefijo.
 */
function idEstable(clave: string): string {
  const hash = createHash("sha1").update(`modo-norte:demo:${clave}`).digest();
  const bytes = Array.from(hash.subarray(0, 16));

  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

/** Medianoche UTC de hoy, corrida `dias`. */
function dia(dias: number): Date {
  const hoy = new Date();
  return new Date(
    Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + dias),
  );
}

/** El instante de ahora, truncado al segundo: el `iat` de un token va en
 *  segundos enteros (ver `instanteDeInvalidacion` en src/lib/auth/sesion.ts). */
function ahoraAlSegundo(): Date {
  return new Date(Math.floor(Date.now() / 1000) * 1000);
}

/**
 * Contra qué base se está por correr, **sin** usuario ni contraseña: para que
 * quien lo lance vea si es la que cree antes de poner `--si`.
 */
function baseDeDatos(): string {
  try {
    const url = new URL(process.env["DATABASE_URL"] ?? "");
    return `${url.hostname}${url.port ? `:${url.port}` : ""}${url.pathname}`;
  } catch {
    return "(DATABASE_URL no definida o ilegible)";
  }
}

function plural(cantidad: number, uno: string, varios: string): string {
  return `${cantidad} ${cantidad === 1 ? uno : varios}`;
}

// --------------------------------------------------------------------------
// Lo que hay
// --------------------------------------------------------------------------

interface Existente {
  /** Las cuentas de demostración que ya están en la base. */
  cuentas: Array<{ id: string; email: string; rol: string }>;
  ids: string[];
  /** Los comercios de esas cuentas (debería ser uno: el del comerciante). */
  comercios: Array<{
    id: string;
    slug: string;
    nombre: string;
    usuarioId: string;
    logo: string | null;
    imagenPortada: string | null;
  }>;
  /** Los cupones de esos comercios. */
  cupones: string[];
}

async function leerExistente(db: Tx | PrismaClient): Promise<Existente> {
  const cuentas = await db.usuario.findMany({
    where: { email: { in: CORREOS } },
    select: { id: true, email: true, rol: true },
  });
  const ids = cuentas.map((cuenta) => cuenta.id);

  const comercios = await db.comercio.findMany({
    where: { usuarioId: { in: ids } },
    select: {
      id: true,
      slug: true,
      nombre: true,
      usuarioId: true,
      logo: true,
      imagenPortada: true,
    },
  });

  const cupones = await db.cupon.findMany({
    where: { comercioId: { in: comercios.map((comercio) => comercio.id) } },
    select: { id: true },
  });

  return { cuentas, ids, comercios, cupones: cupones.map((cupon) => cupon.id) };
}

/** Los canjes «de demostración»: los que pidió una cuenta de demostración
 *  (en el cupón que sea) y los de los cupones de su local (los pida quien
 *  los pida). */
function canjesDeDemo(existente: Existente): Prisma.CanjeWhereInput {
  return {
    OR: [
      { usuarioId: { in: existente.ids } },
      { cuponId: { in: existente.cupones } },
    ],
  };
}

/**
 * Borra los canjes de demostración y deja los contadores como si no hubieran
 * existido.
 *
 * `Cupon.canjesRealizados` cuenta los canjes CANJEADO y se mantiene a mano
 * (ver `confirmarCanje`): borrar filas de `canjes` no lo baja. Si la vecina de
 * demostración canjeó en un cupón **que no es de demostración**, a ese cupón
 * hay que descontarle exactamente lo que se le borra; si no, quedaría con
 * cupo gastado por canjes que ya no existen.
 */
async function borrarCanjes(tx: Tx, existente: Existente): Promise<number> {
  const donde = canjesDeDemo(existente);

  const confirmados = await tx.canje.groupBy({
    by: ["cuponId"],
    where: { AND: [donde, { estado: "CANJEADO" }] },
    _count: { _all: true },
  });

  const { count } = await tx.canje.deleteMany({ where: donde });

  for (const grupo of confirmados) {
    const cupon = await tx.cupon.findUnique({
      where: { id: grupo.cuponId },
      select: { canjesRealizados: true },
    });
    if (!cupon) continue;

    await tx.cupon.update({
      where: { id: grupo.cuponId },
      data: {
        canjesRealizados: Math.max(
          0,
          cupon.canjesRealizados - grupo._count._all,
        ),
      },
    });
  }

  return count;
}

/**
 * Borra los Tucus de unas cuentas y de unos locales: libreta, compras,
 * visitas, saldos por local y presencias en caja. Va antes de borrar un local,
 * porque los renglones, las compras y los saldos lo referencian con
 * `Restrict`.
 *
 * Una cuenta real no puede recibir Tucus en el local de demostración
 * (`no-corresponde` en `puedeCargar`, src/lib/tucus.ts), así que lo que hay
 * en ese local es todo de las cuentas de demostración.
 */
async function borrarTucusDe(
  tx: Tx,
  usuarios: string[],
  comercios: string[],
): Promise<number> {
  const donde = {
    OR: [{ usuarioId: { in: usuarios } }, { comercioId: { in: comercios } }],
  };
  await tx.movimientoDeTucus.deleteMany({ where: donde });
  const compras = await tx.compraConTucus.deleteMany({ where: donde });
  const visitas = await tx.visita.deleteMany({ where: donde });
  await tx.saldoDeTucus.deleteMany({ where: donde });
  await tx.presenciaEnCaja.deleteMany({ where: donde });
  await tx.paseDeVisita.deleteMany({ where: { usuarioId: { in: usuarios } } });
  return compras.count + visitas.count;
}

/**
 * Deja a las cuentas de demostración sin Tucus, como recién creadas: borra sus
 * compras, visitas, libreta y saldos (y lo cargado en el local de
 * demostración), y les pone el total en cero.
 */
async function borrarTucus(tx: Tx, existente: Existente): Promise<number> {
  const cargas = await borrarTucusDe(
    tx,
    existente.ids,
    existente.comercios.map((comercio) => comercio.id),
  );
  await tx.usuario.updateMany({
    where: { id: { in: existente.ids } },
    data: {
      saldoTucus: 0,
      bienvenidaTucusEn: null,
      tucusCongeladosEn: null,
      ultimoMovimientoVisto: 0,
    },
  });
  return cargas;
}

// --------------------------------------------------------------------------
// --si: crear o reponer
// --------------------------------------------------------------------------

async function sembrarCuenta(tx: Tx, rol: RolDeDemo): Promise<string> {
  const { email, nombre } = CUENTAS_DE_DEMO[rol];

  const existente = await tx.usuario.findUnique({
    where: { email },
    select: { id: true, rol: true },
  });

  if (!existente) {
    const creada = await tx.usuario.create({
      select: { id: true },
      // Sin `passwordHash`: a esta cuenta no se entra con contraseña.
      data: { id: idEstable(`usuario:${rol}`), email, nombre, rol },
    });
    return creada.id;
  }

  await tx.usuario.update({
    where: { id: existente.id },
    data: {
      nombre,
      rol,
      // Se reponen las tres cosas que hacen que la cuenta sólo se abra por los
      // accesos de demostración, por si alguien las tocó en la base.
      passwordHash: null,
      claveTemporal: false,
      documento: null,
      // Si tenía otro rol —la vecina pidió el alta de un local y quedó como
      // COMERCIANTE, por ejemplo—, los tokens que anden dando vueltas dicen el
      // rol viejo: se cierran.
      ...(existente.rol !== rol
        ? { sesionesValidasDesde: ahoraAlSegundo() }
        : {}),
    },
  });

  return existente.id;
}

async function crear(): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const ids = {} as Record<RolDeDemo, string>;
    for (const rol of ROLES_DE_DEMO) ids[rol] = await sembrarCuenta(tx, rol);

    // Un local que no sea el del comerciante sobra: es el que quedó de probar
    // el alta con la vecina. Se borra con sus canjes para que la vecina vuelva
    // a ser una vecina sin local.
    const sobrantes = await tx.comercio.findMany({
      where: { usuarioId: { in: [ids.VECINO, ids.ADMIN] } },
      select: { id: true },
    });
    if (sobrantes.length > 0) {
      const idsDeSobrantes = sobrantes.map((comercio) => comercio.id);
      const cupones = await tx.cupon.findMany({
        where: { comercioId: { in: idsDeSobrantes } },
        select: { id: true },
      });
      await borrarCanjes(tx, {
        cuentas: [],
        ids: [],
        comercios: [],
        cupones: cupones.map((cupon) => cupon.id),
      });
      await borrarTucusDe(tx, [], idsDeSobrantes);
      await tx.comercio.deleteMany({ where: { id: { in: idsDeSobrantes } } });
    }

    const datos = {
      nombre: COMERCIO_DE_DEMO.nombre,
      slug: COMERCIO_DE_DEMO.slug,
      rubro: "OTROS" as const,
      descripcion:
        "Local de demostración: existe sólo para probar la plataforma. No es un comercio del Mercado del Norte y sus cupones no representan ofertas reales.",
      planta: "BAJA" as const,
      numeroLocal: "Demo",
      responsable: "Dato de demostración",
      estado: "APROBADO" as const,
      motivoRechazo: null,
      esEjemplo: true,
    };

    // Se busca por dueño y no por slug: una cuenta tiene un solo comercio, y
    // si probando le cambiaron algo, sigue siendo ése.
    const propio = await tx.comercio.findUnique({
      where: { usuarioId: ids.COMERCIANTE },
      select: { id: true },
    });

    const comercio = propio
      ? await tx.comercio.update({
          where: { id: propio.id },
          select: { id: true },
          data: datos,
        })
      : await tx.comercio.create({
          select: { id: true },
          data: {
            id: idEstable("comercio"),
            usuarioId: ids.COMERCIANTE,
            ...datos,
          },
        });

    const comunes = {
      comercioId: comercio.id,
      condiciones: "Cupón de demostración: no representa una oferta real.",
      // Las fechas se corren con cada corrida, como en el seed.
      vigenteDesde: dia(0),
      vigenteHasta: dia(DIAS_DE_VIGENCIA),
      pausadoPorAdmin: false,
      motivoPausa: null,
    };

    const publicado = {
      ...comunes,
      titulo: "Cupón de demostración",
      detalle:
        "Para probar el circuito completo: pedirlo como vecino, confirmarlo en el mostrador y verlo canjeado.",
      sello: "DEMO",
      // Sin cupo y con varios canjes por persona: se puede repetir la prueba
      // sin tener que reiniciar cada vez.
      cupoTotal: null,
      limitePorUsuario: 10,
      estado: "PUBLICADO" as const,
    };

    const borrador = {
      ...comunes,
      titulo: "Cupón de demostración en borrador",
      detalle:
        "Para probar la edición y la publicación desde el panel del local.",
      sello: "BORRADOR",
      cupoTotal: null,
      limitePorUsuario: 1,
      estado: "BORRADOR" as const,
    };

    // El contador de canjes no se toca: lo baja `--reiniciar`, junto con los
    // canjes que cuenta.
    for (const [clave, cupon] of [
      ["publicado", publicado],
      ["borrador", borrador],
    ] as const) {
      const id = idEstable(`cupon:${clave}`);
      await tx.cupon.upsert({
        where: { id },
        create: { id, ...cupon },
        update: cupon,
      });
    }
  });
}

// --------------------------------------------------------------------------
// --quitar
// --------------------------------------------------------------------------

/** Lo que el administrador de demostración decidió sobre cosas **que no son
 *  de demostración**: lo que alguien tiene que mirar antes de borrar. */
async function decisionesSobreLoReal(
  db: Tx | PrismaClient,
  existente: Existente,
): Promise<string[]> {
  const idsDeComercios = existente.comercios.map((comercio) => comercio.id);

  const registros = await db.registroDeAdmin.findMany({
    // `notIn` deja afuera los nulos, que es lo que se quiere: una decisión
    // sobre un comercio no tiene cupón, y eso no la vuelve «sobre lo real».
    where: {
      adminId: { in: existente.ids },
      OR: [
        { comercioId: { notIn: idsDeComercios } },
        { cuponId: { notIn: existente.cupones } },
      ],
    },
    orderBy: { creadoEn: "asc" },
    select: {
      accion: true,
      creadoEn: true,
      comercio: { select: { nombre: true } },
      cupon: { select: { titulo: true } },
    },
  });

  return registros.map(
    (registro) =>
      `${registro.creadoEn.toISOString()}  ${registro.accion}  ` +
      (registro.cupon ? `cupón «${registro.cupon.titulo}» de ` : "") +
      `«${registro.comercio?.nombre ?? "(comercio borrado)"}»`,
  );
}

/** Los renglones de «Actividad» que se van con la demostración. */
function registrosDeDemo(existente: Existente): Prisma.RegistroDeAdminWhereInput {
  return {
    OR: [
      // Lo que hizo el administrador de demostración. `adminId` es
      // `Restrict`: sin borrar esto, la cuenta no se puede borrar.
      { adminId: { in: existente.ids } },
      // Lo que cualquier administrador hizo sobre el local, los cupones o las
      // cuentas de demostración. Esas referencias son `SetNull`: si no se
      // borraran, quedarían renglones que no dicen sobre qué fueron.
      { comercioId: { in: existente.comercios.map((comercio) => comercio.id) } },
      { cuponId: { in: existente.cupones } },
      { usuarioId: { in: existente.ids } },
    ],
  };
}

/**
 * Borra las tres cuentas y todo lo suyo, en una transacción y en el orden que
 * piden las claves foráneas:
 *
 *  1. Los canjes (`Canje.cuponId` es `Restrict`: con canjes, un cupón no se
 *     borra), ajustando los contadores de los cupones ajenos.
 *  2. Los renglones de «Actividad» (`RegistroDeAdmin.adminId` es `Restrict`).
 *  3. Los cupones y el local.
 *  4. Las cuentas.
 *
 * ⚠️ **Lo que NO se deshace.** Si el administrador de demostración aprobó,
 * rechazó o suspendió un comercio de verdad, o pausó un cupón de verdad, ese
 * comercio o ese cupón **quedan como él los dejó** y el renglón que decía
 * quién lo hizo se borra con la cuenta. El script lista esas decisiones antes
 * de borrar (y en el modo sin `--si`): hay que revisarlas a mano.
 *
 * Tampoco borra del disco las imágenes que se le hayan subido al local: no
 * sabe dónde está el almacenamiento. Las nombra para que se puedan borrar.
 */
async function quitar(tx: Tx, existente: Existente): Promise<void> {
  await borrarCanjes(tx, existente);
  await borrarTucus(tx, existente);
  await tx.registroDeAdmin.deleteMany({ where: registrosDeDemo(existente) });
  await tx.cupon.deleteMany({ where: { id: { in: existente.cupones } } });
  await tx.comercio.deleteMany({
    where: { id: { in: existente.comercios.map((comercio) => comercio.id) } },
  });
  await tx.usuario.deleteMany({ where: { id: { in: existente.ids } } });
}

// --------------------------------------------------------------------------
// Principal
// --------------------------------------------------------------------------

type Modo = "crear" | "quitar" | "reiniciar" | "cerrar-sesiones";

function leerArgumentos(): { modo: Modo; confirmado: boolean } {
  const argumentos = process.argv.slice(2);
  const conocidos = ["--si", "--quitar", "--reiniciar", "--cerrar-sesiones"];

  const desconocido = argumentos.find((valor) => !conocidos.includes(valor));
  if (desconocido) {
    console.error(
      `\n✗ No conozco «${desconocido}».\n` +
        "  Uso: npm run db:demo -- [--quitar | --reiniciar | --cerrar-sesiones] [--si]\n",
    );
    process.exit(1);
  }

  const modos = (["quitar", "reiniciar", "cerrar-sesiones"] as const).filter(
    (modo) => argumentos.includes(`--${modo}`),
  );
  if (modos.length > 1) {
    console.error("\n✗ De a una cosa por vez: elegí una sola de las opciones.\n");
    process.exit(1);
  }

  return { modo: modos[0] ?? "crear", confirmado: argumentos.includes("--si") };
}

async function main(): Promise<void> {
  const { modo, confirmado } = leerArgumentos();
  const existente = await leerExistente(prisma);

  console.log(`\nBase de datos: ${baseDeDatos()}`);
  console.log(
    existente.cuentas.length === 0
      ? "Cuentas de demostración: ninguna."
      : `Cuentas de demostración: ${existente.cuentas
          .map((cuenta) => `${cuenta.email} (${cuenta.rol})`)
          .join(", ")}.`,
  );

  const sinConfirmar =
    "\nNo se tocó nada. Para hacerlo, agregá --si al mismo comando.\n";

  if (modo === "crear") {
    console.log(
      "\n→ Crear o reponer:\n" +
        ROLES_DE_DEMO.map(
          (rol) =>
            `    · ${CUENTAS_DE_DEMO[rol].email} (${rol}, «${CUENTAS_DE_DEMO[rol].nombre}»), sin contraseña\n`,
        ).join("") +
        `    · «${COMERCIO_DE_DEMO.nombre}» (/locales/${COMERCIO_DE_DEMO.slug}), APROBADO y marcado como ejemplo\n` +
        "    · 2 cupones: uno PUBLICADO (sin cupo, 10 por persona) y uno en BORRADOR\n" +
        "  El local y el cupón publicado se ven en el sitio mientras existan.",
    );

    if (!confirmado) return console.log(sinConfirmar);

    await crear();
    console.log(
      "\n✓ Listo. Las cuentas no tienen contraseña: se entra sólo por los accesos\n" +
        "  de demostración (DEMO_LLAVE y DEMO_VENCE; ver docs/despliegue.md).\n",
    );
    return;
  }

  if (existente.cuentas.length === 0) {
    console.log("\nNo hay cuentas de demostración: no hay nada que hacer.\n");
    return;
  }

  if (modo === "cerrar-sesiones") {
    console.log(
      "\n→ Cerrar las sesiones abiertas de las cuentas de demostración.\n" +
        "  Quien esté adentro vuelve a la pantalla de ingreso.",
    );
    if (!confirmado) return console.log(sinConfirmar);

    await prisma.usuario.updateMany({
      where: { id: { in: existente.ids } },
      data: { sesionesValidasDesde: ahoraAlSegundo() },
    });
    console.log("\n✓ Sesiones cerradas.\n");
    return;
  }

  const canjes = await prisma.canje.count({ where: canjesDeDemo(existente) });

  if (modo === "reiniciar") {
    console.log(
      `\n→ Borrar ${plural(canjes, "canje", "canjes")} de demostración (los que pidieron\n` +
        "  las cuentas de demostración y los de los cupones de su local) y\n" +
        "  descontarlos de los contadores. Las cuentas, el local y los cupones quedan.\n" +
        "→ Dejar a las cuentas de demostración sin Tucus: sin compras, visitas\n" +
        "  ni movimientos, con todos los saldos en cero.",
    );
    if (!confirmado) return console.log(sinConfirmar);

    const [borrados, visitas] = await prisma.$transaction(async (tx) => [
      await borrarCanjes(tx, existente),
      await borrarTucus(tx, existente),
    ]);
    console.log(
      `\n✓ ${plural(borrados, "canje borrado", "canjes borrados")} y ` +
        `${plural(visitas, "carga de Tucus borrada", "cargas de Tucus borradas")}.\n`,
    );
    return;
  }

  // --quitar
  const registros = await prisma.registroDeAdmin.count({
    where: registrosDeDemo(existente),
  });
  const sobreLoReal = await decisionesSobreLoReal(prisma, existente);
  const imagenes = existente.comercios.flatMap((comercio) =>
    [comercio.logo, comercio.imagenPortada].filter(
      (ruta): ruta is string => ruta !== null,
    ),
  );

  console.log(
    "\n→ Borrar:\n" +
      `    · ${plural(existente.cuentas.length, "cuenta", "cuentas")} de demostración\n` +
      `    · ${plural(existente.comercios.length, "comercio", "comercios")}` +
      (existente.comercios.length > 0
        ? ` (${existente.comercios.map((comercio) => `«${comercio.nombre}»`).join(", ")})`
        : "") +
      ` y ${plural(existente.cupones.length, "cupón", "cupones")}\n` +
      `    · ${plural(canjes, "canje", "canjes")}\n` +
      `    · ${plural(registros, "renglón", "renglones")} de «Actividad»`,
  );

  if (sobreLoReal.length > 0) {
    console.log(
      "\n⚠ El administrador de demostración decidió sobre cosas que NO son de\n" +
        "  demostración. Borrar la cuenta borra el renglón, NO deshace la decisión:\n" +
        "  revisá cómo quedó cada una en /admin antes o después de borrar.\n" +
        sobreLoReal.map((linea) => `    · ${linea}\n`).join(""),
    );
  }

  if (imagenes.length > 0) {
    console.log(
      "\n  Estas imágenes del local quedan en el disco (ALMACENAMIENTO_LOCAL);\n" +
        "  se pueden borrar a mano:\n" +
        imagenes.map((ruta) => `    · ${ruta}\n`).join(""),
    );
  }

  if (!confirmado) return console.log(sinConfirmar);

  await prisma.$transaction((tx) => quitar(tx, existente));
  console.log("\n✓ Cuentas de demostración borradas, con todo lo suyo.\n");
}

main()
  .catch((error: unknown) => {
    console.error(
      "\n✗",
      error instanceof Error ? error.message : String(error),
      "\n",
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
