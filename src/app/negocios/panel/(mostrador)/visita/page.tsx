import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { anularVisita, buscarVecino, sumarVisita } from "@/actions/tucus";
import { AlTope } from "@/components/canje/al-tope";
import { CuentaRegresiva } from "@/components/canje/cuenta-regresiva";
import { Resultado } from "@/components/canje/resultado";
import { Alerta } from "@/components/ui/alerta";
import { BotonConfirmar } from "@/components/ui/boton-confirmar";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { IconoQr } from "@/components/ui/iconos";
import { esCodigo } from "@/lib/canjes";
import { horaDelDia } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { contextoDelPanel } from "@/lib/panel";
import { formatearTucus, textoDeNoSumar, TUCUS_POR_VISITA } from "@/lib/tucus";
import { visitaEnMostrador, visitasRecientesDelComercio } from "@/lib/tucus-datos";

/*
  Se llega con el código del pase en la URL (`?p=`, el del «Mi QR» del
  vecino), igual que a «Canjear» con el de un cupón: no se indexa, es dinámica
  y no le pasa su dirección a otro sitio.
*/
export const metadata: Metadata = {
  title: "Sumar visita",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const RUTA = "/negocios/panel/visita";

type Parametros = Record<string, string | string[] | undefined>;

/** Lo que las acciones dejan en la URL, dicho para quien está en el mostrador. */
const AVISOS: Record<string, { tipo: "exito" | "advertencia"; texto: string }> = {
  ritmo: {
    tipo: "advertencia",
    texto: "Hiciste muchos intentos seguidos. Esperá unos minutos y volvé a probar.",
  },
  error: {
    tipo: "advertencia",
    texto: "No pudimos completar la operación. Probá de nuevo en un momento.",
  },
  anulada: { tipo: "exito", texto: "Visita anulada. Le descontamos los Tucus al vecino." },
  "ya-anulada": { tipo: "advertencia", texto: "Esa visita ya estaba anulada." },
  "fuera-de-plazo": {
    tipo: "advertencia",
    texto: "Pasaron más de 24 horas: esa visita ya no se puede anular.",
  },
  "no-encontrada": { tipo: "advertencia", texto: "No encontramos esa visita." },
  "ya-gastados": {
    tipo: "advertencia",
    texto: "El vecino ya gastó esos Tucus, así que la visita no se puede anular.",
  },
};

const BOTON_GRANDE = "h-16 rounded-2xl text-xl font-semibold";
const ENLACE_GRANDE =
  "flex h-16 w-full items-center justify-center rounded-2xl bg-municipal-500 text-xl font-semibold text-white transition-colors hover:bg-municipal-600 active:bg-municipal-700";

function Tarjeta({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-tinta-900/10 bg-white p-4 shadow-[0_10px_30px_-20px_rgb(5_23_55/0.35)] sm:p-7">
      {children}
    </section>
  );
}

/** El campo para tipear el código corto del QR del vecino. */
function Buscador({ conFoco }: { conFoco: boolean }) {
  return (
    <form action={buscarVecino} className="space-y-3">
      <label htmlFor="codigo" className="titulo block text-2xl text-tinta-900">
        Código del vecino
      </label>
      <input
        id="codigo"
        name="codigo"
        type="text"
        required
        autoFocus={conFoco}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        maxLength={16}
        placeholder="ABC-DEF"
        aria-describedby="ayuda-codigo"
        className="block h-16 w-full rounded-2xl border-2 border-tinta-900/25 bg-white text-center font-mono text-3xl font-bold tracking-[0.18em] text-tinta-950 uppercase placeholder:font-normal placeholder:text-slate-300 focus:border-municipal-500 focus:outline-none"
      />
      <BotonEnvio ancho textoEnviando="Buscando…" className={BOTON_GRANDE}>
        Buscar
      </BotonEnvio>
      <p id="ayuda-codigo" className="text-sm leading-relaxed text-slate-600">
        Son los 6 caracteres que aparecen debajo del QR en «Mis Tucus».
      </p>
    </form>
  );
}

function AyudaDelQr() {
  return (
    <p className="mt-5 flex items-start gap-3 rounded-2xl border border-tinta-900/10 bg-white p-4 text-sm leading-relaxed text-slate-600">
      <IconoQr className="mt-0.5 size-6 shrink-0 text-municipal-600" />
      <span>
        <strong className="font-semibold text-tinta-900">
          Lo más rápido es escanear el QR
        </strong>{" "}
        de «Mis Tucus» con la cámara de tu celular: se abre esta pantalla lista
        para sumar. Cada visita le da al vecino {formatearTucus(TUCUS_POR_VISITA)}.
      </span>
    </p>
  );
}

/** Las visitas que el local sumó en las últimas 24 horas, para poder anularlas. */
async function Recientes({ comercioId, ahora }: { comercioId: string; ahora: Date }) {
  const visitas = await visitasRecientesDelComercio(comercioId, ahora);
  if (visitas.length === 0) return null;

  return (
    <section aria-labelledby="recientes" className="mt-8">
      <h2 id="recientes" className="volanta text-slate-500">
        Visitas de las últimas 24 horas
      </h2>
      <ul className="mt-3 divide-y divide-tinta-900/10 rounded-2xl border border-tinta-900/10 bg-white">
        {visitas.map((visita) => (
          <li key={visita.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-medium text-tinta-900">{visita.nombre}</p>
              <p className="text-sm text-slate-500">
                {horaDelDia(visita.creadoEn)} h ·{" "}
                {visita.anuladaEn ? "anulada" : `+${visita.tucus} Tucus`}
              </p>
            </div>
            {visita.anulable && (
              <BotonConfirmar
                accion={anularVisita}
                campos={{ id: visita.id }}
                confirmacion={`¿Anular la visita de ${visita.nombre}? Se le descuentan ${visita.tucus} Tucus.`}
                variante="fantasma"
              >
                Anular
              </BotonConfirmar>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function SumarVisita({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const [{ sesion, comercio }, parametros] = await Promise.all([
    contextoDelPanel(),
    searchParams,
  ]);

  if (comercio.estado !== "APROBADO") {
    return (
      <Alerta tipo="advertencia" titulo="Todavía no podés sumar visitas" className="rounded-2xl">
        {comercio.estado === "PENDIENTE"
          ? "Tu local está en revisión. Vas a poder sumar visitas cuando la Municipalidad apruebe el alta."
          : "El alta de tu local no fue aprobada. Corregila desde el panel y volvé a enviarla."}
      </Alerta>
    );
  }

  // La Municipalidad pausó las visitas del local: se dice antes de escanear,
  // no después. Las recientes siguen a la vista (y se pueden anular).
  if (comercio.visitasBloqueadas) {
    const { titulo, texto } = textoDeNoSumar("visitas-bloqueadas");
    return (
      <>
        <Alerta tipo="advertencia" titulo={titulo} className="rounded-2xl">
          {texto}
        </Alerta>
        <Recientes comercioId={comercio.id} ahora={new Date()} />
      </>
    );
  }

  const ahora = new Date();
  const codigo = primero(parametros.p);
  const listo = primero(parametros.listo);
  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;

  // ----------------------------------------------------------------- Éxito
  if (listo !== undefined) {
    return (
      <>
        <AlTope clave={`listo:${listo}`} />
        <h1 className="sr-only">Visita sumada</h1>
        <Resultado tono="exito" titulo="¡Visita sumada!">
          <p className="font-semibold text-tinta-900">
            +{formatearTucus(TUCUS_POR_VISITA)} para {listo.slice(0, 30)}
          </p>
        </Resultado>
        <Link href={RUTA} className={`${ENLACE_GRANDE} mt-4`}>
          Sumar otra visita
        </Link>
        <p className="mt-4 text-center text-sm leading-relaxed text-slate-600">
          ¿Te equivocaste? Podés anularla abajo durante 24 horas.
        </p>
        <Recientes comercioId={comercio.id} ahora={ahora} />
      </>
    );
  }

  // ------------------------------------------------------------------ Nada
  if (codigo === undefined) {
    return (
      <>
        <h1 className="sr-only">Sumar una visita</h1>
        {clave === "no-encontrado" ? (
          <Resultado tono="error" titulo="No encontramos ese código" className="mb-4">
            <p className="text-sm">
              Revisá que esté bien escrito y que el QR del vecino no haya
              vencido: dura 10 minutos.
            </p>
          </Resultado>
        ) : (
          aviso && (
            <Alerta tipo={aviso.tipo} className="mb-4 rounded-2xl">
              {aviso.texto}
            </Alerta>
          )
        )}
        <Tarjeta>
          <Buscador conFoco={clave !== "no-encontrado"} />
        </Tarjeta>
        <AyudaDelQr />
        <Recientes comercioId={comercio.id} ahora={ahora} />
      </>
    );
  }

  // --------------------------------------------------------- El QR leído
  const visita = esCodigo(codigo)
    ? await visitaEnMostrador({
        codigo,
        comercio,
        comercianteId: sesion.id,
        ahora,
      })
    : null;

  if (!visita) {
    return (
      <>
        <AlTope clave="no-encontrado" />
        <h1 className="sr-only">Sumar una visita</h1>
        <Resultado tono="error" titulo="No encontramos ese QR">
          <p className="text-sm">
            Pedile al vecino que abra «Mis Tucus» de nuevo y volvé a escanearlo.
          </p>
        </Resultado>
        <div className="mt-4">
          <Tarjeta>
            <Buscador conFoco={false} />
          </Tarjeta>
        </div>
      </>
    );
  }

  if (!visita.veredicto.ok) {
    const motivo = textoDeNoSumar(visita.veredicto.motivo);
    return (
      <>
        <AlTope clave={`no:${visita.veredicto.motivo}`} />
        <h1 className="sr-only">No se puede sumar la visita</h1>
        <Resultado tono="error" titulo={motivo.titulo}>
          <p className="text-sm">{motivo.texto}</p>
          {visita.veredicto.motivo !== "propio" && (
            <p className="mt-2 text-sm text-slate-600">
              Vecino: <strong className="font-semibold text-tinta-900">{visita.vecino.nombre}</strong>
            </p>
          )}
        </Resultado>
        <Link href={RUTA} className={`${ENLACE_GRANDE} mt-4`}>
          Volver
        </Link>
      </>
    );
  }

  // ----------------------------------------------------------------- Sumar
  return (
    <>
      <AlTope clave={`sumar:${clave}`} />
      <h1 className="volanta mb-2 text-municipal-600">Vas a sumar una visita</h1>
      {aviso && (
        <Alerta tipo={aviso.tipo} className="mb-3 rounded-2xl">
          {aviso.texto}
        </Alerta>
      )}
      <Tarjeta>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-tinta-900/10 ring-1 ring-tinta-900/10">
          <div className="bg-papel-50 px-4 py-2.5">
            <dt className="text-xs text-slate-500">Vecino</dt>
            <dd className="truncate text-lg font-semibold text-tinta-900">
              {visita.vecino.nombre}
            </dd>
          </div>
          <div className="bg-papel-50 px-4 py-2.5">
            <dt className="text-xs text-slate-500">El QR vence en</dt>
            <dd className="text-lg font-semibold text-tinta-900">
              <CuentaRegresiva restanteMs={visita.expiraEn.getTime() - ahora.getTime()} />
            </dd>
          </div>
        </dl>

        <form action={sumarVisita.bind(null, codigo)} className="mt-4">
          <BotonEnvio ancho textoEnviando="Sumando…" className={BOTON_GRANDE}>
            Sumar visita · +{TUCUS_POR_VISITA} Tucus
          </BotonEnvio>
        </form>
      </Tarjeta>

      <p className="mt-3 text-center">
        <Link
          href={RUTA}
          className="inline-block px-4 py-2 text-sm font-medium text-slate-600 hover:text-tinta-900"
        >
          Cancelar
        </Link>
      </p>
    </>
  );
}
