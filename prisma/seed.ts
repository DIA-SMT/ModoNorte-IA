/**
 * Datos de ejemplo — MODO NORTE+, Mercado del Norte.
 *
 * Se ejecuta con `npm run db:seed`. Carga los locales y cupones de
 * demostración, los mismos que muestran las páginas de presentación
 * (`src/lib/ejemplos.ts`), para que el directorio y el canje tengan con qué
 * probarse antes de que haya comercios de verdad.
 *
 * Tres cosas que este seed hace distinto del de FerIA, a propósito:
 *
 *  · **No borra nada.** Es idempotente: busca por correo, por slug o por id y
 *    crea o actualiza. Se puede correr las veces que haga falta, también sobre
 *    una base que ya tiene comercios reales.
 *  · **Todo lo que carga queda marcado.** Los comercios llevan
 *    `esEjemplo: true` y no tienen nombre de fantasía («Local 12 ·
 *    Fiambrería»): el sitio lo firma la Municipalidad y no puede presentar un
 *    comercio inventado como si existiera. Los correos usan `.invalid`, un
 *    dominio reservado que no puede existir, así que no son de nadie.
 *  · **Las cuentas con contraseña son sólo para desarrollo**, y sólo las que
 *    tengan su variable definida. Ver `sembrarCuentasDePrueba`.
 *
 * El script no usa los alias de TypeScript (`@/…`), así corre bajo `tsx` sin
 * configurar nada. Lo único que importa de `src/` es la lista de promociones,
 * por ruta relativa, para que los ejemplos estén escritos en un solo lugar.
 */

import { createHash } from "node:crypto";

import bcrypt from "bcryptjs";
import { PrismaClient, type Planta, type Rubro } from "@prisma/client";

import { PROMOCIONES } from "../src/lib/ejemplos";

const prisma = new PrismaClient();

/** El mismo costo que usa la aplicación. Ver src/lib/auth/password.ts. */
const COSTO_BCRYPT = 10;

/** Cuánto dura un cupón de ejemplo desde el día en que se corre el seed. */
const DIAS_DE_VIGENCIA = 60;

// --------------------------------------------------------------------------
// Producción
// --------------------------------------------------------------------------

/**
 * ¿Esto está corriendo contra la base de producción?
 *
 * Dos señales, y alcanza con una:
 *
 *  · `DATABASE_URL` contiene `BASE_DE_PRODUCCION`, que es cualquier parte que
 *    la identifique (el host, el nombre de la base). Es el mecanismo de FerIA,
 *    y es el que cubre el caso peligroso: alguien en su máquina, con la URL de
 *    producción en el `.env`.
 *  · `NODE_ENV` es `production`, que es como corre en el servidor.
 */
function esProduccion(): boolean {
  const marca = process.env.BASE_DE_PRODUCCION;
  const url = process.env.DATABASE_URL ?? "";

  return (
    process.env.NODE_ENV === "production" ||
    Boolean(marca && url.includes(marca))
  );
}

/**
 * En producción el seed no corre salvo que se lo pidan con todas las letras.
 *
 * No borra nada, así que no es el desastre que sería en FerIA; pero publica
 * comercios inventados en el sitio de la Municipalidad, y eso tiene que ser
 * una decisión y no un comando que se escapó. `PERMITIR_SEED_EN_PROD=si` es
 * deliberadamente incómoda: va delante del comando, no en el `.env`.
 */
function abortarSiEsProduccion(): void {
  if (!esProduccion()) return;

  if (process.env.PERMITIR_SEED_EN_PROD === "si") {
    console.warn(
      "\n⚠ Corriendo el seed CONTRA PRODUCCIÓN porque PERMITIR_SEED_EN_PROD=si.\n" +
        "  Se cargan sólo los comercios de ejemplo (marcados `esEjemplo`).\n" +
        "  Las cuentas de prueba con contraseña NO se crean.\n",
    );
    return;
  }

  console.error(
    "\n✗ Esto es producción (por NODE_ENV o porque DATABASE_URL coincide con\n" +
      "  BASE_DE_PRODUCCION), y el seed carga comercios de ejemplo.\n\n" +
      "  Si de verdad querés mostrarlos en el sitio real, corré con\n" +
      "  PERMITIR_SEED_EN_PROD=si delante del comando.\n",
  );
  process.exit(1);
}

// --------------------------------------------------------------------------
// Utilidades
// --------------------------------------------------------------------------

/**
 * Un UUID que sale siempre igual para la misma clave.
 *
 * Es lo que hace idempotente al seed donde no hay una columna única por la
 * cual buscar —los cupones—: el mismo cupón de ejemplo tiene el mismo id en
 * cada corrida, y entonces se actualiza en vez de duplicarse. Tiene la forma
 * de un UUID versión 5 (un hash con los bits de versión puestos), que es lo
 * que espera la columna.
 */
function idEstable(clave: string): string {
  const hash = createHash("sha1").update(`modo-norte:${clave}`).digest();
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

// --------------------------------------------------------------------------
// Los locales de ejemplo
// --------------------------------------------------------------------------

interface LocalDeEjemplo {
  /** Para el correo y el slug: «local-12», «isla-3». */
  clave: string;
  /** Sin nombre de fantasía: el número del puesto y lo que vende. */
  nombre: string;
  numeroLocal: string;
  planta: Planta;
  rubro: Rubro;
  descripcion: string;
  horarios: string;
  /** Los `id` de `PROMOCIONES` (src/lib/ejemplos.ts) que son de este local. */
  promociones: string[];
}

/*
  Uno por cada local que aparece en las promociones del prototipo, con la
  planta y el rubro que dice ahí. Ninguno lleva teléfono, WhatsApp ni redes: en
  Argentina no hay un rango de números reservado para ficción, así que un
  número con forma válida siempre puede ser el de una persona real.
*/
const LOCALES: LocalDeEjemplo[] = [
  {
    clave: "local-04",
    nombre: "Local 04 · Pizzería",
    numeroLocal: "04",
    planta: "ALTA",
    rubro: "GASTRONOMIA",
    descripcion: "Pizza al corte y por porción, en la barra del patio de comidas.",
    horarios: "Todos los días, de 11 a 23 h",
    promociones: ["p1"],
  },
  {
    clave: "local-12",
    nombre: "Local 12 · Fiambrería",
    numeroLocal: "12",
    planta: "BAJA",
    rubro: "ALMACEN_Y_FIAMBRERIA",
    descripcion: "Fiambres, quesos y picadas para llevar.",
    horarios: "Lunes a sábado, de 8 a 20 h",
    promociones: ["p2"],
  },
  {
    clave: "local-21",
    nombre: "Local 21 · Indumentaria",
    numeroLocal: "21",
    planta: "BAJA",
    rubro: "INDUMENTARIA",
    descripcion: "Ropa de temporada para toda la familia.",
    horarios: "Lunes a sábado, de 9 a 21 h",
    promociones: ["p3"],
  },
  {
    clave: "isla-3",
    nombre: "Isla 3 · Cafetería",
    numeroLocal: "Isla 3",
    planta: "ALTA",
    rubro: "GASTRONOMIA",
    descripcion: "Café, medialunas y desayunos en la terraza.",
    horarios: "Todos los días, de 8 a 20 h",
    promociones: ["p4"],
  },
  {
    clave: "local-30",
    nombre: "Local 30 · Hogar y descanso",
    numeroLocal: "30",
    planta: "ALTA",
    rubro: "HOGAR",
    descripcion: "Colchones, ropa de cama y artículos para el hogar.",
    horarios: "Lunes a sábado, de 9 a 21 h",
    promociones: ["p5"],
  },
  {
    clave: "local-08",
    nombre: "Local 08 · Peluquería",
    numeroLocal: "08",
    planta: "ALTA",
    rubro: "SERVICIOS",
    descripcion: "Corte, color y peinado, con o sin turno.",
    horarios: "Martes a sábado, de 9 a 19 h",
    promociones: ["p6"],
  },
  {
    clave: "local-15",
    nombre: "Local 15 · Almacén",
    numeroLocal: "15",
    planta: "BAJA",
    rubro: "ALMACEN_Y_FIAMBRERIA",
    descripcion: "Almacén de ramos generales y empanadas por docena.",
    horarios: "Lunes a sábado, de 8 a 20 h",
    promociones: ["p7"],
  },
  {
    clave: "local-26",
    nombre: "Local 26 · Indumentaria",
    numeroLocal: "26",
    planta: "BAJA",
    rubro: "INDUMENTARIA",
    descripcion: "Indumentaria y accesorios.",
    horarios: "Lunes a sábado, de 9 a 21 h",
    promociones: ["p8"],
  },
];

/** El local que queda a nombre de la cuenta de prueba de comerciante. */
const LOCAL_DE_LA_CUENTA_DE_PRUEBA = "local-12";

const CORREO_ADMIN = "admin@ejemplo.invalid";
const CORREO_COMERCIANTE = "comerciante@ejemplo.invalid";
const CORREO_VECINO = "vecino@ejemplo.invalid";

// --------------------------------------------------------------------------
// Carga
// --------------------------------------------------------------------------

/**
 * Crea o actualiza una cuenta, buscándola por correo.
 *
 * Sin `password`, la cuenta queda sin contraseña: no se puede entrar a ella
 * por el formulario, y tampoco por CiDiTuc, que no engancha por correo las
 * cuentas `.invalid` (ver `src/lib/cidituc-vecino.ts`). Es una cuenta que
 * existe sólo para ser dueña de un comercio de ejemplo.
 *
 * Al actualizar no se toca el rol de una cuenta que ya existía con otro: el
 * seed carga ejemplos, no reparte permisos.
 */
async function sembrarCuenta(datos: {
  email: string;
  nombre: string;
  rol: "VECINO" | "COMERCIANTE" | "ADMIN";
  password?: string;
}): Promise<string> {
  const passwordHash = datos.password
    ? await bcrypt.hash(datos.password, COSTO_BCRYPT)
    : undefined;

  const cuenta = await prisma.usuario.upsert({
    where: { email: datos.email },
    select: { id: true },
    create: {
      id: idEstable(`usuario:${datos.email}`),
      email: datos.email,
      nombre: datos.nombre,
      rol: datos.rol,
      passwordHash: passwordHash ?? null,
    },
    update: {
      nombre: datos.nombre,
      ...(passwordHash ? { passwordHash } : {}),
    },
  });

  return cuenta.id;
}

/** Crea o actualiza un local de ejemplo con sus cupones. Devuelve cuántos. */
async function sembrarLocal(
  local: LocalDeEjemplo,
  usuarioId: string,
): Promise<number> {
  const slug = `ejemplo-${local.clave}`;

  const datos = {
    usuarioId,
    nombre: local.nombre,
    rubro: local.rubro,
    descripcion: local.descripcion,
    planta: local.planta,
    numeroLocal: local.numeroLocal,
    horarios: local.horarios,
    responsable: "Dato de ejemplo",
    estado: "APROBADO" as const,
    esEjemplo: true,
  };

  const comercio = await prisma.comercio.upsert({
    where: { slug },
    select: { id: true },
    create: { id: idEstable(`comercio:${slug}`), slug, ...datos },
    update: datos,
  });

  for (const idPromocion of local.promociones) {
    const promocion = PROMOCIONES.find((p) => p.id === idPromocion);
    if (!promocion) {
      throw new Error(
        `El local ${local.clave} nombra la promoción «${idPromocion}», que no está en src/lib/ejemplos.ts.`,
      );
    }

    const cupon = {
      comercioId: comercio.id,
      titulo: promocion.titulo,
      detalle: promocion.detalle,
      sello: promocion.sello,
      condiciones: "Cupón de ejemplo: no representa una oferta real.",
      // Las fechas se corren con cada corrida, así los ejemplos no vencen
      // mientras el sitio siga en demostración.
      vigenteDesde: dia(0),
      vigenteHasta: dia(DIAS_DE_VIGENCIA),
      diasYHorarios: promocion.vigencia,
      limitePorUsuario: 1,
    };

    await prisma.cupon.upsert({
      where: { id: idEstable(`cupon:${slug}:${promocion.id}`) },
      create: {
        id: idEstable(`cupon:${slug}:${promocion.id}`),
        estado: "PUBLICADO",
        ...cupon,
      },
      // Al actualizar no se pisan el estado ni el contador: si alguien pausó
      // un cupón de ejemplo o probó canjes, volver a correr el seed no lo
      // deshace.
      update: cupon,
    });
  }

  return local.promociones.length;
}

/**
 * Lee una de las `SEED_PASSWORD_*`. Devuelve `null` si no está definida, y
 * corta si está pero es demasiado corta: una cuenta de prueba con contraseña
 * «1234» en una base que después alguien expone es una puerta abierta.
 */
function passwordDePrueba(nombre: string): string | null {
  const valor = process.env[nombre];
  if (!valor) return null;

  if (valor.length < 8) {
    console.error(`\n✗ ${nombre} tiene que tener al menos 8 caracteres.\n`);
    process.exit(1);
  }

  return valor;
}

/**
 * Lo que sólo existe fuera de producción: un comercio PENDIENTE, para probar
 * la aprobación municipal, y hasta tres cuentas con contraseña, una por rol.
 *
 * Cada cuenta se crea **sólo si su variable está definida**. No hay contraseña
 * por defecto y no la va a haber: en FerIA las contraseñas del seed estuvieron
 * escritas en el repositorio, y la cuenta ADMIN de un deploy terminó con una
 * contraseña que conocía cualquiera que lo abriera.
 */
async function sembrarCuentasDePrueba(): Promise<string[]> {
  const creadas: string[] = [];

  const passwordAdmin = passwordDePrueba("SEED_PASSWORD_ADMIN");
  if (passwordAdmin) {
    await sembrarCuenta({
      email: CORREO_ADMIN,
      nombre: "Administración (prueba)",
      rol: "ADMIN",
      password: passwordAdmin,
    });
    creadas.push(`${CORREO_ADMIN} (ADMIN)`);
  }

  const passwordVecino = passwordDePrueba("SEED_PASSWORD_VECINO");
  if (passwordVecino) {
    await sembrarCuenta({
      email: CORREO_VECINO,
      nombre: "Vecino de prueba",
      rol: "VECINO",
      password: passwordVecino,
    });
    creadas.push(`${CORREO_VECINO} (VECINO)`);
  }

  // La de comerciante se crea en `main`, porque tiene que existir antes de
  // cargar su local; acá sólo se informa.
  if (passwordDePrueba("SEED_PASSWORD_COMERCIANTE")) {
    creadas.push(
      `${CORREO_COMERCIANTE} (COMERCIANTE, dueño del ${LOCAL_DE_LA_CUENTA_DE_PRUEBA})`,
    );
  }

  // Un alta sin revisar. Su dueño ya es COMERCIANTE, como pasa con las de
  // verdad: el rol lo da **pedir** el alta (`pedirAltaDeComercio`), no la
  // aprobación. Lo que espera a la Municipalidad es el estado del comercio.
  // (`sembrarCuenta` no le cambia el rol a una cuenta que ya existía: en una
  // base sembrada antes de este cambio, esta cuenta sigue como VECINO.)
  const solicitanteId = await sembrarCuenta({
    email: "ejemplo-local-33@ejemplo.invalid",
    nombre: "Solicitante de ejemplo",
    rol: "COMERCIANTE",
  });

  const pendiente = {
    usuarioId: solicitanteId,
    nombre: "Local 33 · Regalería",
    rubro: "OTROS" as const,
    descripcion: "Alta de ejemplo, a la espera de la revisión municipal.",
    planta: "ALTA" as const,
    numeroLocal: "33",
    responsable: "Dato de ejemplo",
    esEjemplo: true,
  };

  await prisma.comercio.upsert({
    where: { slug: "ejemplo-local-33" },
    create: {
      id: idEstable("comercio:ejemplo-local-33"),
      slug: "ejemplo-local-33",
      estado: "PENDIENTE",
      ...pendiente,
    },
    // No se pisa el estado: si ya lo aprobaste o rechazaste probando el panel,
    // queda como lo dejaste.
    update: pendiente,
  });

  return creadas;
}

async function main(): Promise<void> {
  abortarSiEsProduccion();

  const conCuentasDePrueba = !esProduccion();

  // La cuenta de prueba de comerciante, si corresponde, es la dueña de uno de
  // los locales de ejemplo en lugar de la cuenta sin contraseña.
  const passwordComerciante = conCuentasDePrueba
    ? passwordDePrueba("SEED_PASSWORD_COMERCIANTE")
    : null;

  console.log("→ Cargando los locales de ejemplo…");

  let cupones = 0;

  for (const local of LOCALES) {
    const esElDePrueba =
      passwordComerciante !== null &&
      local.clave === LOCAL_DE_LA_CUENTA_DE_PRUEBA;

    const usuarioId = esElDePrueba
      ? await sembrarCuenta({
          email: CORREO_COMERCIANTE,
          nombre: "Comerciante de prueba",
          rol: "COMERCIANTE",
          password: passwordComerciante,
        })
      : await sembrarCuenta({
          email: `ejemplo-${local.clave}@ejemplo.invalid`,
          nombre: `Titular de ejemplo · ${local.nombre}`,
          rol: "COMERCIANTE",
        });

    cupones += await sembrarLocal(local, usuarioId);
  }

  console.log(
    `  ${LOCALES.length} comercios aprobados y ${cupones} cupones publicados, todos marcados como ejemplo.`,
  );

  if (!conCuentasDePrueba) {
    console.log("\n✓ Listo. En producción no se crean cuentas de prueba.\n");
    return;
  }

  console.log("→ Cargando lo que es sólo para desarrollo…");
  const cuentas = await sembrarCuentasDePrueba();

  console.log("  1 comercio pendiente de aprobación (Local 33).");

  if (cuentas.length > 0) {
    console.log("  Cuentas de prueba con contraseña:");
    for (const cuenta of cuentas) console.log(`    · ${cuenta}`);
  } else {
    console.log(
      "  Ninguna cuenta con contraseña: definí SEED_PASSWORD_ADMIN,\n" +
        "  SEED_PASSWORD_COMERCIANTE o SEED_PASSWORD_VECINO en el .env para crearlas.",
    );
  }

  console.log("\n✓ Listo.\n");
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
