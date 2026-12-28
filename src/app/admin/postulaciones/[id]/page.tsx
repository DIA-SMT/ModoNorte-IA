import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { rechazarPostulacionDeLocal } from "@/actions/postulaciones";
import { AccionConMotivo } from "@/components/admin/acciones";
import { AceptarPostulacion } from "@/components/admin/aceptar-postulacion";
import { Dato, ENLACE, Seccion } from "@/components/admin/piezas";
import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { estilosBoton } from "@/components/ui/boton";
import { adminActual } from "@/lib/admin-datos";
import { MOTIVO_NO_EN_DEMO, puedeGestionarCuentas } from "@/lib/admin-reglas";
import {
  ESTADOS_DE_POSTULACION,
  PLANTAS,
  RUBROS,
  TONO_ESTADO_DE_POSTULACION,
} from "@/lib/etiquetas";
import { fechaLarga, fechaYHora } from "@/lib/fechas";
import { origenPublico } from "@/lib/origen";
import { mensajeDeAceptacion, mensajeDeRechazo } from "@/lib/postulaciones";
import { obtenerPostulacion } from "@/lib/postulaciones-datos";
import { formatearWhatsapp, linkWhatsapp } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "Postulación",
  robots: { index: false, follow: false },
};

/** Una postulación entera, con lo que se puede hacer con ella. */
export default async function PostulacionDeAdmin({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [admin, { id }] = await Promise.all([adminActual(), params]);
  const p = await obtenerPostulacion(id, admin);
  if (!p) notFound();

  const ahora = new Date();
  const permiso = puedeGestionarCuentas(admin);
  const origen =
    origenPublico(process.env.NEXT_PUBLIC_APP_URL, await headers()) ?? "";
  const mensaje =
    p.estado === "ACEPTADA"
      ? mensajeDeAceptacion(p, origen)
      : p.estado === "RECHAZADA"
        ? mensajeDeRechazo(p, p.motivo ?? "", origen)
        : null;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={
            p.estado === "PENDIENTE"
              ? "/admin/postulaciones"
              : `/admin/postulaciones?estado=${p.estado}`
          }
          className={`${ENLACE} text-sm`}
        >
          ← Postulaciones
        </Link>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <h1 className="titulo min-w-0 text-3xl break-words text-tinta-900 sm:text-4xl">
            {p.nombre}
          </h1>
          <Badge tono={TONO_ESTADO_DE_POSTULACION[p.estado]} conPunto>
            {ESTADOS_DE_POSTULACION[p.estado]}
          </Badge>
        </div>
        <p className="mt-2 text-slate-600">
          Llegó el {fechaYHora(p.creadoEn, ahora)}
          {p.revisadoEn &&
            ` · Revisada por ${p.revisadoPor?.nombre ?? "una cuenta que ya no existe"} el ${fechaYHora(p.revisadoEn, ahora)}`}
        </p>
      </div>

      {p.otras.length > 0 && (
        <Alerta
          tipo="advertencia"
          titulo="Hay otras con el mismo correo o documento"
        >
          <ul className="space-y-1">
            {p.otras.map((otra) => (
              <li key={otra.id}>
                <Link
                  href={`/admin/postulaciones/${otra.id}`}
                  className={ENLACE}
                >
                  {otra.nombre}
                </Link>{" "}
                · {ESTADOS_DE_POSTULACION[otra.estado]} ·{" "}
                {fechaLarga(otra.creadoEn, ahora)}
              </li>
            ))}
          </ul>
        </Alerta>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Seccion titulo="El local" nota="Es lo que se publica al aceptarla.">
          <dl className="grid gap-5 sm:grid-cols-2">
            <Dato rotulo="Rubro">{RUBROS[p.rubro]}</Dato>
            <Dato rotulo="Instagram">
              {p.instagram ? `@${p.instagram}` : null}
            </Dato>
            <Dato rotulo="Descripción" className="sm:col-span-2">
              <span className="whitespace-pre-line">{p.descripcion}</span>
            </Dato>
            <Dato rotulo="Planta que indicó">
              {p.planta ? PLANTAS[p.planta] : null}
            </Dato>
            <Dato rotulo="Número que indicó">{p.numeroLocal}</Dato>
          </dl>
        </Seccion>

        <Seccion
          titulo="Quién se postula"
          nota="Lo escribió la persona y nadie lo verificó todavía."
        >
          <dl className="grid gap-5 sm:grid-cols-2">
            <Dato rotulo="Nombre y apellido">{p.responsable}</Dato>
            <Dato rotulo="DNI o CUIL">{p.documento}</Dato>
            <Dato rotulo="Correo">
              <span className="break-all">{p.email}</span>
            </Dato>
            <Dato rotulo="WhatsApp">{formatearWhatsapp(p.whatsapp)}</Dato>
          </dl>
        </Seccion>
      </div>

      <Seccion
        titulo={p.estado === "ACEPTADA" ? "Aceptada" : "Decidir"}
        nota={
          p.estado === "ACEPTADA"
            ? undefined
            : "Verificá quién es antes de aceptar: el documento es con el que después va a entrar por CiDiTuc."
        }
      >
        <div className="space-y-6">
          {p.estado === "RECHAZADA" && (
            <div>
              <p className="text-sm text-slate-500">Motivo del rechazo</p>
              <p className="mt-1 whitespace-pre-line text-tinta-900">
                {p.motivo}
              </p>
            </div>
          )}

          {permiso.ok ? (
            <AceptarPostulacion
              id={p.id}
              aceptada={p.estado === "ACEPTADA"}
              planta={p.planta ?? ""}
              numeroLocal={p.numeroLocal ?? ""}
            />
          ) : (
            <Alerta tipo="info">{MOTIVO_NO_EN_DEMO}</Alerta>
          )}

          {permiso.ok && p.estado === "PENDIENTE" && (
            <AccionConMotivo
              accion={rechazarPostulacionDeLocal}
              campos={{ id: p.id }}
              etiqueta="¿Por qué no se acepta?"
              ayuda="Va en el mensaje de WhatsApp para la persona. Decile qué puede corregir."
              textoDeEnvio="Rechazar la postulación"
            >
              Rechazar
            </AccionConMotivo>
          )}

          {mensaje && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <a
                href={linkWhatsapp(p.whatsapp, mensaje)}
                target="_blank"
                rel="noopener noreferrer"
                className={estilosBoton("contorno", "md")}
              >
                Avisar por WhatsApp
              </a>
              {p.comercio && (
                <Link
                  href={`/admin/comercios/${p.comercio.id}`}
                  className={`${ENLACE} text-sm`}
                >
                  Ver el local
                </Link>
              )}
              <p className="w-full text-sm text-slate-500">
                Abre el mensaje ya escrito para que lo revises y lo mandes. No
                sale solo.
              </p>
            </div>
          )}
        </div>
      </Seccion>
    </div>
  );
}
