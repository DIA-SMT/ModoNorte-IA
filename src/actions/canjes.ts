"use server";

import { redirect } from "next/navigation";

import { normalizarCodigoCorto } from "@/lib/canjes";
import {
  buscarCanjePorCodigoCorto,
  datosParaEmitir,
  emitirCanje,
  registrarAnulacion,
  registrarConfirmacion,
  veredictoDeEmision,
} from "@/lib/canjes-datos";
import { crearLimiteDeRitmo } from "@/lib/limite-de-ritmo";
import { leerPagina } from "@/lib/paginacion";
import { contextoDeAccion } from "@/lib/panel";
import { requerirSesion } from "@/lib/session";
import { uuid } from "@/lib/validations/comunes";

/**
 * El canje, de punta a punta: el vecino pide un código, el comercio lo busca,
 * lo confirma y, si se equivocó, lo anula.
 *
 * Las cuatro acciones tienen la misma forma:
 *
 *  1. Quién es. El vecino, con `requerirSesion`; el comercio, con
 *     `contextoDeAccion` (sesión contra la base, rol COMERCIANTE y su comercio
 *     por `usuarioId`). Nada de eso viene del formulario.
 *  2. Lo que vino de afuera —un id, un código tipeado— validado en su forma
 *     antes de ir a la base.
 *  3. El tope de ritmo.
 *  4. La escritura, en `src/lib/canjes-datos.ts`, que vuelve a aplicar las
 *     reglas adentro de una transacción.
 *
 * Todas **terminan en una redirección**, nunca devuelven un estado: el
 * resultado se lee de la base al dibujar la página siguiente. Así los
 * formularios andan sin JavaScript —que en un mostrador con mala señal es lo
 * que hay mientras la página termina de cargar—, recargar no reenvía nada, y
 * ningún mensaje de error crudo tiene por dónde llegar a la pantalla: lo que
 * viaja es una palabra clave en la URL que la página traduce.
 *
 * En los logs queda el error, nunca un código: los códigos no se registran.
 */

const RUTA_CANJEAR = "/negocios/panel/canjear";
const RUTA_HISTORIAL = "/negocios/panel/canjes";

const DIEZ_MINUTOS = 10 * 60 * 1000;

/**
 * Códigos nuevos por persona: diez cada diez minutos.
 *
 * Emitir no reserva cupo, así que pedir de más no le saca nada a nadie; el
 * tope es para que un botón apretado en bucle no llene la tabla. Volver a ver
 * el código que ya se tiene no cuenta.
 */
const superaTopeDeEmisiones = crearLimiteDeRitmo({
  ventanaMs: DIEZ_MINUTOS,
  maximo: 10,
});

/**
 * Búsquedas de código corto por comerciante: treinta cada diez minutos.
 *
 * **Esto es lo que frena adivinar códigos.** Uno corto tiene seis caracteres
 * y se busca sólo entre los vigentes del propio local; con treinta intentos
 * por ventana, acertarle a uno es una lotería. En un mostrador son tres por
 * minuto sin parar, que tipeando no se alcanza; y el QR no pasa por acá.
 */
const superaTopeDeBusquedas = crearLimiteDeRitmo({
  ventanaMs: DIEZ_MINUTOS,
  maximo: 30,
});

/**
 * Confirmaciones por comerciante: sesenta cada diez minutos.
 *
 * Va aparte del de búsquedas para que un local con fila no se quede sin poder
 * confirmar por haber buscado mucho. Confirmar pide el id del canje, que no se
 * adivina; el tope es contra un formulario repetido en bucle.
 */
const superaTopeDeConfirmaciones = crearLimiteDeRitmo({
  ventanaMs: DIEZ_MINUTOS,
  maximo: 60,
});

// --------------------------------------------------------------------------
// Vecino
// --------------------------------------------------------------------------

/**
 * Le da a quien está en sesión un código para ese cupón, y lo lleva a verlo.
 *
 * Si ya tiene uno vigente, es ése: no se crea otro. Si no puede pedirlo —llegó
 * al límite, es su propio local, el cupón dejó de estar a la vista—, vuelve a
 * la página del cupón, que le dice por qué con la misma regla (`puedeEmitir`).
 *
 * Se usa con `.bind(null, cupon.id)` como `action` de un formulario. El id
 * viaja en un campo oculto, o sea que lo escribe quien quiera: se valida.
 */
export async function obtenerCupon(cuponId: string, datos?: FormData): Promise<void> {
  const sesion = await requerirSesion();

  // Desde la app de Tucus (`desde=app`) todo vuelve a la app: el código, el
  // cupón y la lista. Desde el sitio, al sitio. Las dos rutas son fijas; lo
  // único que elige el formulario es cuál de los dos juegos.
  const rutas = datos?.get("desde") === "app" ? RUTAS_EN_LA_APP : RUTAS_EN_EL_SITIO;

  const id = uuid.safeParse(cuponId);
  if (!id.success) redirect(rutas.beneficios);

  const delCupon = `${rutas.beneficios}/${id.data}`;
  let destino: string;

  try {
    destino = await (async () => {
      const ahora = new Date();

      // Primero se mira sin escribir: lo más común es que ya tenga un código
      // o que no pueda pedirlo, y ninguna de las dos cosas gasta del tope.
      const paraEmitir = await datosParaEmitir(sesion.id, id.data);
      if (!paraEmitir) return rutas.beneficios;

      const previo = veredictoDeEmision(paraEmitir, sesion, ahora);
      if (!previo.ok) return destinoSiNoSePuede(previo.estadoDelCupon, delCupon, rutas);
      if (previo.reutilizar) return `${rutas.cupones}/${previo.reutilizar.id}`;

      if (superaTopeDeEmisiones(sesion.id)) return `${delCupon}?aviso=ritmo`;

      const resultado = await emitirCanje(sesion, id.data, ahora);
      if (resultado.ok) return `${rutas.cupones}/${resultado.canjeId}`;
      if (!resultado.veredicto) return rutas.beneficios;
      return destinoSiNoSePuede(resultado.veredicto.estadoDelCupon, delCupon, rutas);
    })();
  } catch (error) {
    console.error("[canjes] no se pudo emitir:", nombreDelError(error));
    destino = `${delCupon}?aviso=error`;
  }

  redirect(destino);
}

/**
 * A dónde va quien no puede pedir el cupón: a su página, que explica el
 * motivo. Salvo que el cupón ya no sea público —finalizado, o de un local que
 * dejó de estar aprobado—: esa página da 404, y se lo lleva a sus cupones.
 */
function destinoSiNoSePuede(
  estadoDelCupon: string | undefined,
  delCupon: string,
  rutas: RutasDeCupones,
): string {
  return estadoDelCupon === "no-publicado"
    ? `${rutas.cupones}?aviso=no-disponible`
    : delCupon;
}

interface RutasDeCupones {
  /** La lista de beneficios; el de cada cupón cuelga de acá. */
  beneficios: string;
  /** Los cupones pedidos; el código de cada uno cuelga de acá. */
  cupones: string;
}

const RUTAS_EN_EL_SITIO: RutasDeCupones = { beneficios: "/beneficios", cupones: "/mis-cupones" };
const RUTAS_EN_LA_APP: RutasDeCupones = {
  beneficios: "/mis-tucus/beneficios",
  cupones: "/mis-tucus/cupones",
};

// --------------------------------------------------------------------------
// Comercio
// --------------------------------------------------------------------------

/**
 * Busca el código corto que el comerciante tipeó y lo lleva a la pantalla de
 * confirmación de ese canje.
 *
 * El código no queda en la URL: lo que viaja es el id del canje, que sólo
 * abre quien es de ese local. Un código que no existe, que venció, que ya se
 * usó o que es de otro local terminan todos en el mismo «no encontramos ese
 * código».
 *
 * El tope cuenta **todos** los intentos, también los mal escritos: si sólo
 * contaran los bien formados, el tope no sería un tope.
 */
export async function buscarCodigo(datos: FormData): Promise<void> {
  const contexto = await contextoDeAccion();
  // Sin sesión de comerciante, la página decide a dónde va (el ingreso o su
  // propia pantalla).
  if (!contexto || contexto.comercio.estado !== "APROBADO") {
    redirect(RUTA_CANJEAR);
  }
  const { sesion, comercio } = contexto;

  if (superaTopeDeBusquedas(sesion.id)) redirect(`${RUTA_CANJEAR}?aviso=ritmo`);

  const codigoCorto = normalizarCodigoCorto(datos.get("codigo"));
  if (!codigoCorto) redirect(`${RUTA_CANJEAR}?aviso=no-encontrado`);

  let canjeId: string | null;
  try {
    canjeId = await buscarCanjePorCodigoCorto(
      comercio.id,
      codigoCorto,
      new Date(),
    );
  } catch (error) {
    console.error("[canjes] no se pudo buscar:", nombreDelError(error));
    redirect(`${RUTA_CANJEAR}?aviso=error`);
  }

  redirect(
    canjeId
      ? `${RUTA_CANJEAR}?id=${canjeId}`
      : `${RUTA_CANJEAR}?aviso=no-encontrado`,
  );
}

/**
 * Confirma un canje en el mostrador.
 *
 * Lo que importa está en `registrarConfirmacion`: una transacción que marca el
 * código, cuenta el cupo y verifica el límite por persona, o no hace nada.
 * Acá sólo se decide a dónde va cada resultado:
 *
 *  · salió bien → la pantalla de éxito de ese canje;
 *  · el canje no es de este local, o no existe → «no encontramos ese código»;
 *  · cualquier otro motivo → de vuelta a la pantalla del canje, que lo lee de
 *    nuevo y dice qué pasó (ya se usó, venció, cupo agotado…).
 *
 * Se usa con `.bind(null, canje.id)`. Que el id venga en un campo oculto no
 * cambia nada: el canje se busca con el `comercioId` de la sesión.
 */
export async function confirmarCanje(canjeId: string): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_CANJEAR);
  const { sesion, comercio } = contexto;

  const id = uuid.safeParse(canjeId);
  if (!id.success) redirect(`${RUTA_CANJEAR}?aviso=no-encontrado`);

  if (superaTopeDeConfirmaciones(sesion.id)) {
    redirect(`${RUTA_CANJEAR}?aviso=ritmo`);
  }

  let destino: string;
  try {
    const resultado = await registrarConfirmacion({
      canjeId: id.data,
      comercio,
      usuarioId: sesion.id,
      ahora: new Date(),
    });

    if (resultado.ok) {
      destino = `${RUTA_CANJEAR}?listo=${id.data}`;
    } else if (resultado.motivo === "ajeno" || resultado.motivo === "propio") {
      destino = `${RUTA_CANJEAR}?aviso=no-encontrado`;
    } else {
      destino = `${RUTA_CANJEAR}?id=${id.data}&aviso=no-confirmado`;
    }
  } catch (error) {
    console.error("[canjes] no se pudo confirmar:", nombreDelError(error));
    destino = `${RUTA_CANJEAR}?id=${id.data}&aviso=error`;
  }

  redirect(destino);
}

/**
 * Anula un canje que el local confirmó, dentro de las 24 horas.
 *
 * Recibe el `FormData` de `BotonConfirmar`, que pregunta antes de enviar. La
 * pregunta es una red; lo que impide anular de más es `registrarAnulacion`.
 */
export async function anularCanje(datos: FormData): Promise<void> {
  const contexto = await contextoDeAccion();
  if (!contexto) redirect(RUTA_HISTORIAL);
  const { sesion, comercio } = contexto;

  const pagina = leerPagina(datos.get("pagina")?.toString());
  const volver = (aviso: string): string =>
    `${RUTA_HISTORIAL}?aviso=${aviso}${pagina > 1 ? `&pagina=${pagina}` : ""}`;

  const id = uuid.safeParse(datos.get("id"));
  if (!id.success) redirect(volver("no-encontrado"));

  // Comparte el tope con las confirmaciones: es la misma mano en el mismo
  // mostrador.
  if (superaTopeDeConfirmaciones(sesion.id)) redirect(volver("ritmo"));

  let aviso: string;
  try {
    const resultado = await registrarAnulacion({
      canjeId: id.data,
      comercioId: comercio.id,
      usuarioId: sesion.id,
      ahora: new Date(),
    });
    aviso = resultado.ok ? "anulado" : resultado.motivo;
  } catch (error) {
    console.error("[canjes] no se pudo anular:", nombreDelError(error));
    aviso = "error";
  }

  redirect(volver(aviso));
}

/**
 * Lo que se escribe en el log de un error.
 *
 * De un error de Prisma, sólo su clase y su código (`P2002`), no el mensaje:
 * ése trae la consulta y a veces sus valores, y entre los valores de estas
 * consultas hay códigos de canje. Los demás mensajes los escribimos nosotros
 * y no llevan datos.
 */
function nombreDelError(error: unknown): string {
  if (!(error instanceof Error)) return "error desconocido";
  if (!error.name.startsWith("PrismaClient")) {
    return `${error.name}: ${error.message}`;
  }
  const codigo = (error as { code?: unknown }).code;
  return typeof codigo === "string" ? `${error.name} ${codigo}` : error.name;
}
