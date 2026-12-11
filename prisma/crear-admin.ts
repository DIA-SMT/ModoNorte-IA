/**
 * Alta de una cuenta de administración del panel.
 *
 *   npm run db:admin -- alguien@smt.gob.ar --nombre "Dirección de Inteligencia Artificial"
 *   npm run db:admin -- alguien@smt.gob.ar --nombre "…" --documento 20123456781
 *
 * Es la **única** forma de crear una cuenta ADMIN: no hay registro con
 * contraseña, y el seed sólo crea una de prueba fuera de producción. Esto hace
 * sólo el alta, y nada más.
 *
 * `--documento` es opcional y sirve para que esa persona pueda entrar también
 * por CiDiTuc: es su CUIL o su DNI, sólo dígitos. Sin él, la cuenta entra
 * únicamente con contraseña, porque el ingreso por CiDiTuc no engancha una
 * cuenta de administración por coincidir en el correo (ver
 * `src/lib/cidituc-vecino.ts`).
 *
 * LA CONTRASEÑA SALE DEL ENTORNO, NUNCA DE UN ARGUMENTO. En la línea de
 * comandos quedaría en el historial del shell y en la lista de procesos, donde
 * la ve cualquiera que corra `ps`. Va en `PASSWORD_ADMIN`, en el `.env` —que
 * está en `.gitignore`— o delante del comando en un shell con el historial
 * apagado.
 *
 * Es reejecutable y no pisa nada: si la cuenta ya existe no le toca la
 * contraseña, sólo se asegura de que tenga rol ADMIN. Para **cambiar** una
 * contraseña existente está `npm run db:clave`.
 *
 * ⚠️ Si la cuenta ya existía con otro rol —un vecino o un comerciante—, esto la
 * **asciende** a ADMIN. El script lo avisa antes de hacerlo, y al ascenderla
 * le cierra las sesiones abiertas para que el rol nuevo valga desde el próximo
 * ingreso y no quede un token viejo dando vueltas.
 *
 * El script es autocontenido a propósito, como el seed: no importa nada de
 * `src/`, así corre bajo `tsx` sin depender de los alias de TypeScript.
 */

import { randomUUID } from "node:crypto";

import bcrypt from "bcryptjs";
import { PrismaClient, Rol } from "@prisma/client";

const prisma = new PrismaClient();

/** El mismo costo que usa la aplicación. Ver src/lib/auth/password.ts. */
const COSTO = 10;

interface Argumentos {
  email: string;
  nombre: string;
  documento: string | null;
}

function leerArgumentos(): Argumentos {
  const argumentos = process.argv.slice(2);

  const email = argumentos.find((valor) => !valor.startsWith("--"));
  if (!email || !email.includes("@")) {
    console.error(
      "\n✗ Falta el correo de la cuenta.\n" +
        '  Uso: npm run db:admin -- alguien@smt.gob.ar --nombre "Nombre que se ve en el panel"\n',
    );
    process.exit(1);
  }

  const posicionNombre = argumentos.indexOf("--nombre");
  const nombre =
    posicionNombre >= 0 ? argumentos[posicionNombre + 1] : undefined;

  if (!nombre) {
    console.error(
      "\n✗ Falta --nombre.\n" +
        "  Es lo que se muestra en el encabezado del panel, así que tiene que\n" +
        "  decir de quién es la cuenta y no repetir el correo.\n",
    );
    process.exit(1);
  }

  const posicionDocumento = argumentos.indexOf("--documento");
  let documento: string | null = null;

  if (posicionDocumento >= 0) {
    // Sólo dígitos, como lo manda CiDiTuc: así la búsqueda por documento del
    // ingreso lo encuentra aunque acá se haya escrito con guiones o puntos.
    documento = (argumentos[posicionDocumento + 1] ?? "").replace(/\D/g, "");

    if (!/^\d{6,11}$/.test(documento)) {
      console.error(
        "\n✗ --documento tiene que ser un CUIL (11 dígitos) o un DNI.\n",
      );
      process.exit(1);
    }
  }

  return { email: email.toLowerCase(), nombre, documento };
}

async function main(): Promise<void> {
  const { email, nombre, documento } = leerArgumentos();

  const existente = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true, rol: true, passwordHash: true },
  });

  if (existente) {
    // Ya existe: no se le toca la contraseña, sólo se le asegura el rol.
    const asciende = existente.rol !== Rol.ADMIN;

    console.log(
      asciende
        ? `→ La cuenta ${email} ya existía con rol ${existente.rol}: pasa a ADMIN.`
        : `→ La cuenta ${email} ya era ADMIN: le actualizo los datos.`,
    );

    await prisma.usuario.update({
      where: { id: existente.id },
      data: {
        nombre,
        rol: Rol.ADMIN,
        ...(documento ? { documento } : {}),
        // Cambió de rol: los tokens que tuviera dicen el rol viejo. Se trunca
        // al segundo porque el `iat` de un JWT va en segundos enteros (ver
        // `instanteDeInvalidacion` en src/lib/auth/sesion.ts).
        ...(asciende
          ? {
              sesionesValidasDesde: new Date(
                Math.floor(Date.now() / 1000) * 1000,
              ),
            }
          : {}),
      },
    });

    console.log(
      "\n✓ Listo. La contraseña quedó como estaba" +
        (existente.passwordHash
          ? ".\n"
          : ": NO tiene, así que entra sólo por CiDiTuc.\n") +
        "  Para ponerle o cambiarle una: npm run db:clave -- " +
        email +
        "\n",
    );
    return;
  }

  const password = process.env["PASSWORD_ADMIN"];

  if (!password) {
    console.error(
      "\n✗ Falta PASSWORD_ADMIN.\n" +
        "  Es la contraseña con la que va a entrar la cuenta nueva. Ponela en el\n" +
        "  .env (está en .gitignore) y volvé a correr. No va como argumento: en\n" +
        "  la línea de comandos queda en el historial y en la lista de procesos.\n",
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("\n✗ PASSWORD_ADMIN tiene que tener al menos 8 caracteres.\n");
    process.exit(1);
  }

  console.log(`→ Creando la cuenta ${email}…`);

  await prisma.usuario.create({
    data: {
      id: randomUUID(),
      email,
      nombre,
      rol: Rol.ADMIN,
      passwordHash: await bcrypt.hash(password, COSTO),
      documento,
    },
  });

  console.log(
    `\n✓ ${email} ya puede entrar desde /ingresar, en «Comercios y administración».\n` +
      "  La contraseña es la que pusiste en PASSWORD_ADMIN: sacala del .env\n" +
      "  cuando termines, que ya cumplió.\n",
  );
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
