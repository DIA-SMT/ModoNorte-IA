import { ingresarComoDemo, quitarDemoDeEsteNavegador } from "@/actions/demo";
import { Alerta } from "@/components/ui/alerta";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { CUENTAS_DE_DEMO, ROLES_DE_DEMO } from "@/lib/demo-cuentas";

/**
 * El bloque «Accesos de demostración» de la pantalla de ingreso.
 *
 * ⚠️ **Es un Server Component y tiene que seguir siéndolo.** No lleva
 * `"use client"` y nada de cliente lo importa: así el texto de los botones y
 * la referencia a la acción existen sólo en el HTML de quien los recibe, y no
 * en un archivo de JavaScript que baja cualquiera que abra el sitio. En FerIA
 * el panel equivalente decidía si mostrarse adentro de un componente de
 * cliente, y las credenciales quedaron en el bundle de producción con el panel
 * «apagado».
 *
 * **No decide nada.** Si se dibuja o no lo resuelve la página en el servidor
 * (`demoEnEsteNavegador`), y lo que vale es lo que vuelve a verificar la
 * acción. Acá sólo llega lo que hay que mostrar.
 *
 * Cada botón es un `<form>` con una Server Action y no un enlace: entrar
 * cambia estado, y un GET que abre una sesión lo dispara cualquier página
 * ajena con una imagen. Anda sin JavaScript.
 */

/** Los avisos que puede dejar `ingresarComoDemo` en la URL. */
const AVISOS: Record<string, string> = {
  espera:
    "Demasiados ingresos de demostración seguidos. Esperá unos minutos y volvé a probar.",
  error:
    "No pudimos abrir la cuenta de demostración. Probá de nuevo en un momento.",
  "sin-cuentas":
    "Esa cuenta de demostración no está cargada, o alguien la modificó. Hay que volver a correr «npm run db:demo -- --si» en el servidor.",
};

export function AccesosDemo({
  hasta,
  aviso,
  publica = false,
  volverA = "",
}: {
  /** Hasta cuándo vale, ya redactado: «28 de diciembre, 23:59 h». */
  hasta: string;
  /** El valor de `?demo=` en la URL, si vino. */
  aviso?: string | undefined;
  /** Abierta a cualquiera (DEMO_PUBLICA): no depende de este navegador. */
  publica?: boolean;
  /** A dónde volver después de entrar (ya validado por la página). */
  volverA?: string;
}) {
  const mensaje = aviso ? AVISOS[aviso] : undefined;

  return (
    <section
      aria-labelledby="accesos-demo"
      className="rounded-3xl border-2 border-dashed border-acento-500 bg-acento-50 p-7 sm:p-9"
    >
      <p className="volanta text-acento-900">
        {publica ? "Para probar la plataforma" : "Sólo en este navegador"}
      </p>
      <h2 id="accesos-demo" className="titulo mt-3 text-2xl text-tinta-900">
        Accesos de demostración
      </h2>
      <p className="mt-3 leading-relaxed text-slate-700">
        Entrá con un clic a una cuenta de prueba de cada tipo. Son cuentas
        marcadas como demostración: lo que hagas con ellas queda a la vista
        como tal.
      </p>

      {mensaje && (
        <Alerta tipo="advertencia" className="mt-5">
          {mensaje}
        </Alerta>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {ROLES_DE_DEMO.map((rol) => {
          const cuenta = CUENTAS_DE_DEMO[rol];

          return (
            <form key={rol} action={ingresarComoDemo}>
              <input type="hidden" name="rol" value={rol} />
              {volverA && <input type="hidden" name="volverA" value={volverA} />}
              <BotonEnvio variante="acento" ancho textoEnviando="Entrando…">
                {cuenta.etiqueta}
              </BotonEnvio>
              <p className="mt-1.5 text-center text-xs leading-snug text-slate-600">
                {cuenta.detalle}
              </p>
            </form>
          );
        })}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-dashed border-acento-500/60 pt-5 text-sm text-slate-700">
        <p>
          Disponible hasta el{" "}
          <strong className="font-semibold text-tinta-900">{hasta}</strong>.
        </p>
        {!publica && (
          <form action={quitarDemoDeEsteNavegador}>
            <button
              type="submit"
              className="cursor-pointer font-medium text-tinta-900 underline underline-offset-4 hover:text-municipal-700"
            >
              Quitar de este navegador
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
