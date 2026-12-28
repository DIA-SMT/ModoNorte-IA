import type { ReactNode } from "react";

import { CampoDescripcion } from "@/components/comerciante/campo-descripcion";
import { Campo, Entrada, Seleccion } from "@/components/ui/campo";
import { CampoImagen } from "@/components/ui/campo-imagen";
import { formatearCuit } from "@/lib/cuit";
import { opcionesDe, PLANTAS, RUBROS } from "@/lib/etiquetas";
import { LARGOS_COMERCIO } from "@/lib/validations/comercio";
import { formatearWhatsapp } from "@/lib/whatsapp";

/**
 * Los campos de la ficha de un local. El alta usa una parte
 * (`CamposDeIdentidad`, `CampoWhatsapp`, `CamposDeContacto`) y «Ficha del
 * local» todos, para que cada campo esté escrito una sola vez.
 *
 * No tiene estado: los campos son no controlados (`defaultValue`) y los lee el
 * formulario al enviarse.
 */

/** Lo que ya está guardado, para precargar. En el alta, todo vacío. */
export interface ValoresDeFicha {
  nombre: string;
  rubro: string;
  descripcion: string;
  planta: string;
  numeroLocal: string;
  horarios: string | null;
  whatsapp: string | null;
  telefono: string | null;
  instagram: string | null;
  sitioWeb: string | null;
  responsable: string;
  cuit: string | null;
  /** URL públicas de las imágenes guardadas, ya resueltas. */
  logoUrl: string | null;
  portadaUrl: string | null;
}

export const FICHA_VACIA: ValoresDeFicha = {
  nombre: "",
  rubro: "",
  descripcion: "",
  planta: "",
  numeroLocal: "",
  horarios: null,
  whatsapp: null,
  telefono: null,
  instagram: null,
  sitioWeb: null,
  responsable: "",
  cuit: null,
  logoUrl: null,
  portadaUrl: null,
};

/**
 * La marca al lado de cada rótulo: si ese dato se publica o no.
 *
 * Va en cada campo y no sólo en el título de la sección porque es la pregunta
 * que se hace quien está por escribir su CUIT o su celular, y se la hace en
 * ese campo, no tres pantallas más arriba.
 */
export function Marca({ publico }: { publico: boolean }) {
  return (
    <span
      className={
        "ml-2 inline-block rounded-full px-2 py-0.5 align-middle text-[0.65rem] font-semibold tracking-wide uppercase " +
        (publico
          ? "bg-emerald-50 text-emerald-800"
          : "bg-slate-100 text-slate-600")
      }
    >
      {publico ? "Se publica" : "No se publica"}
    </span>
  );
}

export function Seccion({
  titulo,
  bajada,
  children,
}: {
  titulo: string;
  bajada: ReactNode;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0 border-t border-tinta-900/10 pt-8 first-of-type:border-t-0 first-of-type:pt-0">
      <legend className="titulo float-left w-full text-2xl text-tinta-900">
        {titulo}
      </legend>
      <p className="clear-both pt-2 text-sm leading-relaxed text-slate-600">
        {bajada}
      </p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

type PropsDeCampos = {
  valores: ValoresDeFicha;
  errores?: Record<string, string[]>;
};

/**
 * Nombre, rubro, planta y número. Los comparten la postulación, el alta y la
 * ficha. En la postulación el lugar es opcional: puede no tener un puesto.
 */
export function CamposDeIdentidad({
  valores,
  errores,
  lugarOpcional = false,
}: PropsDeCampos & { lugarOpcional?: boolean }) {
  return (
    <>
      <Campo
        htmlFor="nombre"
        etiqueta={
          <>
            Nombre del local <Marca publico />
          </>
        }
        errores={errores?.nombre}
        requerido
        className="sm:col-span-2"
      >
        <Entrada
          name="nombre"
          defaultValue={valores.nombre}
          maxLength={LARGOS_COMERCIO.nombre}
          autoComplete="organization"
          errores={errores?.nombre}
          required
        />
      </Campo>

      <Campo
        htmlFor="rubro"
        etiqueta={
          <>
            Rubro <Marca publico />
          </>
        }
        errores={errores?.rubro}
        requerido
      >
        <Seleccion
          name="rubro"
          opciones={opcionesDe(RUBROS)}
          placeholder="Elegí un rubro"
          defaultValue={valores.rubro}
          errores={errores?.rubro}
          required
        />
      </Campo>

      <Campo
        htmlFor="planta"
        etiqueta={
          <>
            Planta <Marca publico />
          </>
        }
        errores={errores?.planta}
        requerido={!lugarOpcional}
      >
        <Seleccion
          name="planta"
          opciones={opcionesDe(PLANTAS)}
          placeholder={lugarOpcional ? "Todavía no tengo" : "Elegí la planta"}
          defaultValue={valores.planta}
          errores={errores?.planta}
          required={!lugarOpcional}
        />
      </Campo>

      <Campo
        htmlFor="numeroLocal"
        etiqueta={
          <>
            Número de local <Marca publico />
          </>
        }
        ayuda={
          lugarOpcional
            ? "Sólo si ya tenés un puesto, como figura en el edificio: «12», «Isla 3»."
            : "Como figura en el edificio: «12», «Isla 3»."
        }
        errores={errores?.numeroLocal}
        requerido={!lugarOpcional}
      >
        <Entrada
          name="numeroLocal"
          defaultValue={valores.numeroLocal}
          maxLength={LARGOS_COMERCIO.numeroLocal}
          errores={errores?.numeroLocal}
          required={!lugarOpcional}
        />
      </Campo>
    </>
  );
}

/** El WhatsApp, que en el alta va con los datos obligatorios. */
export function CampoWhatsapp({
  valores,
  errores,
  requerido = false,
}: PropsDeCampos & { requerido?: boolean }) {
  return (
    <Campo
      htmlFor="whatsapp"
      etiqueta={
        <>
          WhatsApp <Marca publico />
        </>
      }
      ayuda="Con característica, sin el 15: 381 512-3456."
      errores={errores?.whatsapp}
      requerido={requerido}
    >
      <Entrada
        name="whatsapp"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        defaultValue={
          valores.whatsapp ? formatearWhatsapp(valores.whatsapp) : ""
        }
        maxLength={40}
        errores={errores?.whatsapp}
        required={requerido}
      />
    </Campo>
  );
}

/**
 * Las formas de contacto. En el alta el WhatsApp es obligatorio, porque es por
 * donde se le avisa a quien la pide; en la ficha se puede sacar.
 */
export function CamposDeContacto({
  valores,
  errores,
  conWhatsapp = true,
}: PropsDeCampos & { conWhatsapp?: boolean }) {
  return (
    <>
      {conWhatsapp && <CampoWhatsapp valores={valores} errores={errores} />}

      <Campo
        htmlFor="telefono"
        etiqueta={
          <>
            Teléfono <Marca publico />
          </>
        }
        ayuda="Un fijo u otro número de contacto."
        errores={errores?.telefono}
      >
        <Entrada
          name="telefono"
          type="tel"
          inputMode="tel"
          defaultValue={valores.telefono ?? ""}
          maxLength={40}
          errores={errores?.telefono}
        />
      </Campo>

      <Campo
        htmlFor="instagram"
        etiqueta={
          <>
            Instagram <Marca publico />
          </>
        }
        ayuda="Tu usuario, por ejemplo @milocal."
        errores={errores?.instagram}
      >
        <Entrada
          name="instagram"
          defaultValue={valores.instagram ? `@${valores.instagram}` : ""}
          maxLength={120}
          autoCapitalize="none"
          spellCheck={false}
          errores={errores?.instagram}
        />
      </Campo>

      <Campo
        htmlFor="sitioWeb"
        etiqueta={
          <>
            Sitio web <Marca publico />
          </>
        }
        ayuda="Si tenés una página propia."
        errores={errores?.sitioWeb}
      >
        <Entrada
          name="sitioWeb"
          type="text"
          inputMode="url"
          defaultValue={valores.sitioWeb ?? ""}
          maxLength={200}
          autoCapitalize="none"
          spellCheck={false}
          placeholder="www.milocal.com.ar"
          errores={errores?.sitioWeb}
        />
      </Campo>
    </>
  );
}

export function CamposDeFicha({
  valores,
  errores,
  conAyudaDeIA,
  dniDelResponsable,
  children,
}: PropsDeCampos & {
  /** ¿Se ofrece la ayuda para escribir la descripción? */
  conAyudaDeIA: boolean;
  /** Con CiDiTuc, el responsable no se edita: es quien dice la cuenta. */
  dniDelResponsable: string | null;
  /** Lo que cada formulario agrega debajo de las imágenes (quitarlas, por ejemplo). */
  children?: ReactNode;
}) {
  return (
    <div className="space-y-10">
      <Seccion
        titulo="Tu local"
        bajada="Es lo que van a leer los vecinos en la página de tu local y en el directorio del Mercado."
      >
        <CamposDeIdentidad valores={valores} errores={errores} />

        <Campo
          htmlFor="horarios"
          etiqueta={
            <>
              Horarios <Marca publico />
            </>
          }
          ayuda="Por ejemplo: «Lunes a sábado, de 9 a 21 h»."
          errores={errores?.horarios}
        >
          <Entrada
            name="horarios"
            defaultValue={valores.horarios ?? ""}
            maxLength={LARGOS_COMERCIO.horarios}
            errores={errores?.horarios}
          />
        </Campo>

        <CampoDescripcion
          valor={valores.descripcion}
          etiqueta={
            <>
              Descripción <Marca publico />
            </>
          }
          errores={errores?.descripcion}
          conAyuda={conAyudaDeIA}
        />
      </Seccion>

      <Seccion
        titulo="Contacto"
        bajada="Todos son opcionales. Los que completes aparecen en la página de tu local para que te escriban o te llamen; los que dejes vacíos no se muestran."
      >
        <CamposDeContacto valores={valores} errores={errores} />
      </Seccion>

      <Seccion
        titulo="Imágenes"
        bajada="Opcionales. El logo acompaña el nombre de tu local; la portada encabeza su página. Podés sumarlas o cambiarlas más adelante."
      >
        <CampoImagen
          name="logo"
          etiqueta="Logo"
          ayuda="Cuadrado, JPG, PNG o WEBP de hasta 5 MB. Se publica."
          errores={errores?.logo}
          actual={valores.logoUrl}
          vacio="Sin logo"
          forma="cuadrada"
        />
        <CampoImagen
          name="imagenPortada"
          etiqueta="Foto de portada"
          ayuda="Apaisada, JPG, PNG o WEBP de hasta 5 MB. Se publica."
          errores={errores?.imagenPortada}
          actual={valores.portadaUrl}
          vacio="Sin portada"
          forma="apaisada"
        />
        {children}
      </Seccion>

      <Seccion
        titulo="Para la revisión municipal"
        bajada="Estos datos los ve sólo el personal de la Municipalidad que revisa las altas. No aparecen en ninguna página pública."
      >
        {dniDelResponsable ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-slate-700">
              Responsable <Marca publico={false} />
            </p>
            <p className="text-sm text-slate-900">
              {valores.responsable} · DNI {dniDelResponsable}
            </p>
            <p className="text-xs text-slate-500">
              Lo tomamos de tu cuenta de CiDiTuc.
            </p>
          </div>
        ) : (
          <Campo
            htmlFor="responsable"
            etiqueta={
              <>
                Responsable <Marca publico={false} />
              </>
            }
            ayuda="Nombre y apellido de quien responde por el local."
            errores={errores?.responsable}
            requerido
          >
            <Entrada
              name="responsable"
              defaultValue={valores.responsable}
              maxLength={LARGOS_COMERCIO.responsable}
              autoComplete="name"
              errores={errores?.responsable}
              required
            />
          </Campo>
        )}

        <Campo
          htmlFor="cuit"
          etiqueta={
            <>
              CUIT <Marca publico={false} />
            </>
          }
          ayuda="Opcional. Once números, con o sin guiones."
          errores={errores?.cuit}
        >
          <Entrada
            name="cuit"
            inputMode="numeric"
            defaultValue={valores.cuit ? formatearCuit(valores.cuit) : ""}
            maxLength={13}
            placeholder="20-12345678-6"
            errores={errores?.cuit}
          />
        </Campo>
      </Seccion>
    </div>
  );
}
