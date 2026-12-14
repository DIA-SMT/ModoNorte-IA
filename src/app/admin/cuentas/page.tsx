import type { Metadata } from "next";
import Link from "next/link";

import {
  FormularioCuentaNueva,
  RestablecerClave,
} from "@/components/admin/cuentas";
import { ENLACE, EncabezadoDePagina, Seccion } from "@/components/admin/piezas";
import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { estilosBoton } from "@/components/ui/boton";
import { Entrada } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { IconoUsuarios } from "@/components/ui/iconos";
import { Paginacion } from "@/components/ui/paginacion";
import { adminActual, listarCuentasInvitadas } from "@/lib/admin-datos";
import { OCULTO_EN_DEMO, puedeGestionarCuentas } from "@/lib/admin-reglas";
import {
  ESTADOS_COMERCIO,
  ROLES,
  TONO_ESTADO_COMERCIO,
} from "@/lib/etiquetas";
import { fechaLarga } from "@/lib/fechas";
import { LARGO_MAXIMO_BUSQUEDA, leerBusqueda } from "@/lib/filtros-publicos";
import { leerPagina } from "@/lib/paginacion";

export const metadata: Metadata = {
  title: "Cuentas",
  // El layout ya lo dice para todo `/admin`; acá va de nuevo porque esta
  // página lista correos de personas y muestra claves recién generadas.
  robots: { index: false, follow: false },
};

// Depende de quién mira y de cómo está la base ahora. Además, una página
// dinámica Next la sirve con `Cache-Control: no-store`: la respuesta que trae
// una clave recién generada no queda guardada en ninguna caché.
export const dynamic = "force-dynamic";

const RUTA = "/admin/cuentas";

type Parametros = Record<string, string | string[] | undefined>;

/**
 * Las cuentas de comerciante que crea la Municipalidad.
 *
 * Existe porque el ingreso de siempre —CiDiTuc— todavía no está habilitado, y
 * mientras tanto los locales reales tienen que poder cargar su ficha y sus
 * cupones. No es un registro abierto: cada cuenta la crea una persona de la
 * administración, con nombre y apellido, y queda anotado en «Actividad».
 *
 * Lo que **no** hay acá, a propósito: un campo para escribir la contraseña
 * (la genera el sistema), una forma de volver a ver una clave (si se perdió,
 * se restablece), y cuentas de vecino (a los vecinos los identifica CiDiTuc).
 */
export default async function CuentasDeAdmin({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [admin, parametros] = await Promise.all([adminActual(), searchParams]);
  // Sólo para avisarlo arriba: lo que niega es la acción, no esta pantalla.
  const permiso = puedeGestionarCuentas(admin);

  const q = leerBusqueda(parametros.q);
  const listado = await listarCuentasInvitadas({
    q,
    pagina: leerPagina(parametros.pagina),
    quienMira: admin,
  });
  const ahora = new Date();

  return (
    <div className="space-y-8">
      <EncabezadoDePagina
        titulo="Cuentas"
        bajada="Las cuentas de comerciante que crea la Municipalidad, con correo y contraseña, mientras el ingreso con CiDiTuc no esté habilitado. Cada persona entra con una clave temporal, la cambia por una propia y carga los datos de su local."
      />

      {!permiso.ok && (
        <Alerta tipo="advertencia" titulo="Estás en una cuenta de demostración">
          Podés ver esta pantalla, pero crear cuentas y restablecer claves no
          está disponible en la demostración: son cuentas y claves de verdad.
        </Alerta>
      )}

      <Seccion
        titulo="Crear una cuenta de comerciante"
        nota="Una por local. La persona después pide el alta de su comercio desde su cuenta, y esa alta se revisa en «Comercios» como cualquier otra."
      >
        <FormularioCuentaNueva />
      </Seccion>

      <section aria-labelledby="titulo-cuentas" className="space-y-5">
        <h2 id="titulo-cuentas" className="titulo text-2xl text-tinta-900">
          Cuentas creadas
        </h2>

        <form
          method="get"
          action={RUTA}
          role="search"
          className="grid gap-3 rounded-3xl border border-tinta-900/10 bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-end sm:p-5"
        >
          <div className="space-y-1.5">
            <label htmlFor="q" className="block text-sm font-medium text-slate-700">
              Buscar
            </label>
            <Entrada
              name="q"
              type="search"
              defaultValue={q}
              maxLength={LARGO_MAXIMO_BUSQUEDA}
              placeholder="Nombre o correo"
            />
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" className={estilosBoton("primario", "md")}>
              Buscar
            </button>
            {q && (
              <Link href={RUTA} className={ENLACE}>
                Limpiar
              </Link>
            )}
          </div>
        </form>

        {listado.ocultas > 0 && (
          <p className="rounded-2xl border border-dashed border-tinta-900/15 bg-white px-5 py-4 text-sm text-slate-600">
            {listado.ocultas === 1
              ? "1 cuenta de comerciante: "
              : `${listado.ocultas} cuentas de comerciantes: `}
            <strong className="font-semibold text-tinta-900">
              {OCULTO_EN_DEMO}
            </strong>
            . Acá abajo se listan sólo las cuentas de prueba.
          </p>
        )}

        {listado.total === 0 ? (
          <EstadoVacio
            icono={IconoUsuarios}
            titulo={
              q
                ? "Ninguna cuenta coincide con esa búsqueda"
                : "Todavía no hay cuentas creadas"
            }
            descripcion={
              q
                ? "Probá con otra parte del nombre o del correo."
                : "Cuando crees la primera, va a aparecer acá con el estado de su clave y de su local."
            }
          />
        ) : (
          <>
            <p className="text-sm text-slate-500" aria-live="polite">
              {listado.total === 1 ? "1 cuenta" : `${listado.total} cuentas`}
            </p>

            {/* Una lista y no una tabla: cada cuenta tiene que poder mostrar,
                a todo lo ancho, la clave recién restablecida, y en un celular
                una tabla la dejaría adentro de un scroll horizontal. */}
            <ul className="divide-y divide-tinta-900/10 overflow-hidden rounded-3xl border border-tinta-900/10 bg-white">
              {listado.cuentas.map((cuenta) => (
                <li
                  key={cuenta.id}
                  className="grid gap-x-6 gap-y-4 p-5 sm:p-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-start"
                >
                  <div className="min-w-0">
                    <p className="font-semibold break-words text-tinta-900">
                      {cuenta.nombre}
                    </p>
                    <p className="mt-0.5 text-sm break-all text-slate-600">
                      {cuenta.email}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge tono="neutro" tamanio="sm">
                        {ROLES[cuenta.rol]}
                      </Badge>
                      {cuenta.conDocumento && (
                        <Badge tono="celeste" tamanio="sm">
                          Con documento para CiDiTuc
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Clave
                    </p>
                    <div className="mt-1.5">
                      {cuenta.claveTemporal ? (
                        <Badge tono="amarillo" conPunto>
                          Temporal, sin cambiar
                        </Badge>
                      ) : (
                        <Badge tono="verde" conPunto>
                          Ya eligió la suya
                        </Badge>
                      )}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-slate-500">
                      {cuenta.creadoPor
                        ? `Creada por ${cuenta.creadoPor.nombre}`
                        : "No se creó desde este panel"}
                      {" · "}
                      {fechaLarga(cuenta.creadoEn, ahora)}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Local
                    </p>
                    {cuenta.comercio ? (
                      <div className="mt-1.5 space-y-2">
                        <Link
                          href={`/admin/comercios/${cuenta.comercio.id}`}
                          className={`${ENLACE} break-words`}
                        >
                          {cuenta.comercio.nombre}
                        </Link>
                        <div>
                          <Badge
                            tono={TONO_ESTADO_COMERCIO[cuenta.comercio.estado]}
                            conPunto
                          >
                            {ESTADOS_COMERCIO[cuenta.comercio.estado]}
                          </Badge>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-sm text-slate-500">
                        Todavía no dio de alta un local
                      </p>
                    )}
                  </div>

                  <RestablecerClave id={cuenta.id} nombre={cuenta.nombre} />
                </li>
              ))}
            </ul>

            <Paginacion
              pagina={listado.pagina}
              paginas={listado.paginas}
              ruta={RUTA}
              parametros={{ q: q || undefined }}
            />
          </>
        )}
      </section>
    </div>
  );
}
