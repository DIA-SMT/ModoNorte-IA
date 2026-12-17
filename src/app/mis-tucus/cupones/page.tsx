import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";

import { FilaDeCupon } from "@/components/tucus/app/cupones";
import { EncabezadoDePantalla, Tarjeta, TituloDeBloque } from "@/components/tucus/billetera";
import { estadoEfectivoDelCanje, formatearCodigoCorto, momentoDeAnulacion } from "@/lib/canjes";
import { listarCanjesDelUsuario, MAXIMO_DE_CANJES_EN_LISTA, type CanjeEnLista } from "@/lib/canjes-datos";
import { destinoSegunRol } from "@/lib/destinos";
import { fechaYHora, horaDelDia } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { requerirSesion } from "@/lib/session";
import type { EstadoCanje } from "@prisma/client";

export const metadata: Metadata = {
  title: "Mis cupones",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

type Fila = { canje: CanjeEnLista; estado: EstadoCanje };

const BOTON =
  "flex h-12 w-full items-center justify-center rounded-2xl bg-[#145ACB] font-semibold text-white transition-colors hover:bg-[#0F4BAE]";

/** Qué fecha cuenta de un canje, según en qué quedó. */
function cuando({ canje, estado }: Fila, ahora: Date): string {
  switch (estado) {
    case "EMITIDO":
      return `Código ${formatearCodigoCorto(canje.codigoCorto)} · vale hasta las ${horaDelDia(canje.expiraEn)} h`;
    case "CANJEADO":
      return `Canjeado el ${fechaYHora(canje.canjeadoEn ?? canje.actualizadoEn, ahora)}`;
    case "ANULADO":
      return `Anulado el ${fechaYHora(momentoDeAnulacion(canje), ahora)}`;
    case "VENCIDO":
      return `Venció el ${fechaYHora(canje.expiraEn, ahora)}`;
  }
}

/** En los vencidos y anulados, que van juntos, la etiqueta dice cuál es cuál. */
const ETIQUETAS = {
  ANULADO: { texto: "Anulado", tono: "gris" },
  VENCIDO: { texto: "Vencido", tono: "gris" },
} as const;

function Grupo({ titulo, filas, ahora }: { titulo: string; filas: Fila[]; ahora: Date }) {
  if (filas.length === 0) return null;
  return (
    <section>
      <TituloDeBloque>{titulo}</TituloDeBloque>
      <ul className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
        {filas.map((fila) => (
          <FilaDeCupon
            key={fila.canje.id}
            href={`/mis-tucus/cupones/${fila.canje.id}`}
            sello={fila.canje.cupon.sello}
            titulo={fila.canje.cupon.titulo}
            local={fila.canje.cupon.comercio.nombre}
            dato={cuando(fila, ahora)}
            etiqueta={fila.estado === "ANULADO" || fila.estado === "VENCIDO" ? ETIQUETAS[fila.estado] : undefined}
            apagado={fila.estado === "VENCIDO" || fila.estado === "ANULADO"}
            destacado={fila.estado === "EMITIDO"}
          />
        ))}
      </ul>
    </section>
  );
}

/** Los cupones que pidió la persona, dentro de la app: los vigentes primero. */
export default async function MisCuponesEnLaApp({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [sesion, parametros] = await Promise.all([requerirSesion(), searchParams]);
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const ahora = new Date();
  const canjes = await listarCanjesDelUsuario(sesion.id);
  // El estado que cuenta es el efectivo: un código que pasó su hora va con los vencidos.
  const filas: Fila[] = canjes.map((canje) => ({ canje, estado: estadoEfectivoDelCanje(canje, ahora) }));

  return (
    <>
      <EncabezadoDePantalla titulo="Mis cupones" />
      <div className="space-y-7 px-5 lg:max-w-3xl lg:px-0">
        {primero(parametros.aviso) === "no-disponible" && (
          <p role="status" className="rounded-[18px] bg-amber-50 px-5 py-4 text-sm text-amber-900">
            Ese beneficio ya no está disponible: el local lo dio de baja.
          </p>
        )}

        {filas.length === 0 ? (
          <Tarjeta className="space-y-4">
            <div className="flex items-center gap-4">
              <Image src="/tucus/tucus-cara.webp" alt="" width={64} height={64} className="size-14 shrink-0 rounded-full" />
              <p className="text-sm leading-relaxed text-slate-600">
                <span className="block font-semibold text-[#102641]">Todavía no pediste ningún cupón</span>
                Elegí un beneficio, pedí el cupón en el local y mostrale el código al vendedor.
              </p>
            </div>
            <Link href="/mis-tucus/beneficios" className={BOTON}>
              Ver los beneficios
            </Link>
          </Tarjeta>
        ) : (
          <>
            <Grupo titulo="Para usar ahora" filas={filas.filter((f) => f.estado === "EMITIDO")} ahora={ahora} />
            <Grupo titulo="Usados" filas={filas.filter((f) => f.estado === "CANJEADO")} ahora={ahora} />
            <Grupo
              titulo="Vencidos y anulados"
              filas={filas.filter((f) => f.estado === "VENCIDO" || f.estado === "ANULADO")}
              ahora={ahora}
            />
            {canjes.length >= MAXIMO_DE_CANJES_EN_LISTA && (
              <p className="px-1 text-sm text-slate-500">Se muestran los últimos {MAXIMO_DE_CANJES_EN_LISTA}.</p>
            )}
            <Link
              href="/mis-tucus/beneficios"
              className="flex h-12 items-center justify-center rounded-2xl bg-[#145ACB]/10 font-semibold text-[#145ACB] transition-colors hover:bg-[#145ACB]/15"
            >
              Ver más beneficios
            </Link>
          </>
        )}
      </div>
    </>
  );
}
