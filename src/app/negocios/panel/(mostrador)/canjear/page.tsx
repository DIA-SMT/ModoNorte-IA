import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { buscarCodigo, confirmarCanje } from "@/actions/canjes";
import { AlTope } from "@/components/canje/al-tope";
import { CuentaRegresiva } from "@/components/canje/cuenta-regresiva";
import {
  Aviso,
  BOTON_PRINCIPAL,
  CONTENIDO,
  ResultadoEnMostrador,
} from "@/components/comerciante/mostrador";
import { EncabezadoDePantalla, Tarjeta } from "@/components/tucus/billetera";
import { BotonEnvio } from "@/components/ui/boton-envio";
import { IconoQr } from "@/components/ui/iconos";
import {
  CODIGO_NO_ENCONTRADO,
  esCodigo,
  textoDeNoConfirmar,
} from "@/lib/canjes";
import {
  buscarCanjePorCodigo,
  obtenerCanjeDelComercio,
  veredictoDeConfirmacion,
  type CanjeEnMostrador,
} from "@/lib/canjes-datos";
import { horaDelDia } from "@/lib/fechas";
import { primero } from "@/lib/filtros-publicos";
import { contextoDelPanel } from "@/lib/panel";

/*
  A esta página se llega con un código en la URL (`?c=`, el del QR). No se
  indexa, es dinámica —Next la sirve con `no-store`— y no le pasa su dirección
  a ningún otro sitio (`referrer`). Después de confirmar, la acción redirige a
  una URL que ya no lleva el código.
*/
export const metadata: Metadata = {
  title: "Canjear",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const RUTA = "/negocios/panel/canjear";

type Parametros = Record<string, string | string[] | undefined>;

/** Lo que las acciones dejan en la URL, dicho para quien está en el mostrador. */
const AVISOS: Record<string, string> = {
  ritmo:
    "Hiciste muchos intentos seguidos. Esperá unos minutos y volvé a probar.",
  error: "No pudimos completar la operación. Probá de nuevo en un momento.",
  "no-confirmado": "No se llegó a confirmar. Probá de nuevo.",
};

/** El botón grande de los formularios, con el azul de la app de Tucus. */
const BOTON_GRANDE =
  "h-14 rounded-2xl bg-[#145ACB] text-lg font-semibold hover:bg-[#0F4BAE] active:bg-[#0D3F94]";
/** El contenido de cada pantalla: angosto también en la computadora. */
const COLUMNA = `${CONTENIDO} space-y-4 lg:max-w-lg`;

/** El campo para tipear el código corto. */
function Buscador({ conFoco }: { conFoco: boolean }) {
  return (
    <form action={buscarCodigo} className="space-y-3">
      <label htmlFor="codigo" className="block text-xl font-bold text-[#102641]">
        Código del vecino
      </label>
      <input
        id="codigo"
        name="codigo"
        type="text"
        required
        // En el mostrador se llega a esta pantalla para tipear: el foco ya
        // está puesto. No cuando arriba hay un resultado que leer primero.
        autoFocus={conFoco}
        // El teclado común, en mayúsculas y sin corrector: el código mezcla
        // letras y números, y un corrector lo «arregla».
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        // Seis caracteres; con holgura para guiones y espacios.
        maxLength={16}
        placeholder="ABC-DEF"
        aria-describedby="ayuda-codigo"
        className="block h-16 w-full rounded-2xl bg-[#F3F5F9] text-center font-mono text-3xl font-bold tracking-[0.18em] text-[#102641] uppercase ring-2 ring-transparent placeholder:font-normal placeholder:text-slate-300 focus:ring-[#145ACB] focus:outline-none"
      />
      <BotonEnvio ancho textoEnviando="Buscando…" className={BOTON_GRANDE}>
        Buscar
      </BotonEnvio>
      <p id="ayuda-codigo" className="text-sm leading-relaxed text-slate-500">
        Son 6 letras y números; va con o sin guion.
      </p>
    </form>
  );
}

function AyudaDelQr() {
  return (
    <p className="flex items-start gap-3 rounded-[22px] bg-white p-5 text-sm leading-relaxed text-slate-600">
      <IconoQr className="mt-0.5 size-6 shrink-0 text-[#145ACB]" />
      <span>
        <strong className="font-semibold text-[#102641]">
          También podés escanear el QR
        </strong>{" "}
        del vecino con la cámara de tu celular: se abre esta pantalla con el
        cupón listo para confirmar.
      </span>
    </p>
  );
}

/** El cupón de un canje, en chico: qué es y de quién. */
function Cupon({
  canje,
  children,
}: {
  canje: CanjeEnMostrador;
  children?: ReactNode;
}) {
  const { cupon } = canje;
  const condiciones = cupon.condiciones?.trim();

  return (
    <div className="text-left">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="titulo grid size-14 shrink-0 -rotate-6 place-items-center rounded-full bg-acento-400 px-1 text-center text-sm leading-none break-words text-tinta-950"
        >
          {cupon.sello}
        </span>
        <h2 className="min-w-0 text-xl font-bold break-words text-[#102641]">
          {cupon.titulo}
        </h2>
      </div>
      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
        {cupon.detalle}
      </p>
      {condiciones && (
        <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed whitespace-pre-line text-slate-600">
          <strong className="font-semibold text-[#102641]">Condiciones:</strong>{" "}
          {condiciones}
        </p>
      )}
      {children}
    </div>
  );
}

export default async function Canjear({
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
      <>
        <EncabezadoDePantalla titulo="Canjear un cupón" volverA="/negocios/panel" />
        <div className={COLUMNA}>
          <Aviso tono="advertencia" titulo="Todavía no podés canjear cupones">
            {comercio.estado === "PENDIENTE"
              ? "Tu local está en revisión. Vas a poder confirmar canjes cuando la Municipalidad apruebe el alta."
              : "El alta de tu local no fue aprobada. Corregila desde el panel y volvé a enviarla."}
          </Aviso>
        </div>
      </>
    );
  }

  const ahora = new Date();
  const codigo = primero(parametros.c);
  const id = primero(parametros.id);
  const listo = primero(parametros.listo);
  const clave = primero(parametros.aviso) ?? "";
  const aviso = Object.hasOwn(AVISOS, clave) ? AVISOS[clave] : undefined;

  /*
    Qué canje se pidió ver, siempre **entre los de este local**:

      ?c=<código>  → el QR. El código de otro local no se encuentra.
      ?id=<uuid>   → a donde lleva la búsqueda por código corto.
      ?listo=<uuid> → recién confirmado.

    Un valor mal formado no llega a la base: es «no encontrado».
  */
  const pedido = codigo ?? id ?? listo;
  const canje =
    codigo !== undefined
      ? esCodigo(codigo)
        ? await buscarCanjePorCodigo(comercio.id, codigo)
        : null
      : pedido !== undefined
        ? await obtenerCanjeDelComercio(comercio.id, pedido)
        : null;

  // ------------------------------------------------------------------ Nada
  if (pedido === undefined && clave !== "no-encontrado") {
    return (
      <>
        <EncabezadoDePantalla titulo="Canjear un cupón" volverA="/negocios/panel/caja" />
        <div className={COLUMNA}>
          {aviso && <Aviso tono="advertencia">{aviso}</Aviso>}
          <Tarjeta>
            <Buscador conFoco />
          </Tarjeta>
          <AyudaDelQr />
          <p className="pt-1 text-center text-sm">
            <Link href="/negocios/panel/canjes" className="font-semibold text-[#145ACB]">
              Ver el historial de canjes →
            </Link>
          </p>
        </div>
      </>
    );
  }

  // --------------------------------------------------------- No encontrado
  // Un código que no existe, uno de otro local y uno mal escrito: lo mismo.
  if (!canje) {
    return (
      <>
        <AlTope clave="no-encontrado" />
        <EncabezadoDePantalla titulo="Canjear un cupón" volverA={RUTA} />
        <div className={COLUMNA}>
          <ResultadoEnMostrador tono="error" titulo={CODIGO_NO_ENCONTRADO.titulo}>
            <p className="text-sm">{CODIGO_NO_ENCONTRADO.texto}</p>
          </ResultadoEnMostrador>
          <Tarjeta>
            <Buscador conFoco={false} />
          </Tarjeta>
        </div>
      </>
    );
  }

  // --------------------------------------------------------------- Éxito
  if (listo !== undefined && codigo === undefined && canje.estado === "CANJEADO") {
    return (
      <>
        <AlTope clave={`listo:${canje.id}`} />
        <EncabezadoDePantalla titulo="" volverA={RUTA} />
        <h1 className="sr-only">Canje confirmado</h1>
        <div className={COLUMNA}>
          <ResultadoEnMostrador tono="exito" titulo="Canje confirmado" conTucu={false}>
            <p className="text-lg font-semibold">
              {canje.cupon.sello} · {canje.cupon.titulo}
            </p>
            <p className="text-sm">
              Para {canje.vecino}
              {canje.canjeadoEn ? ` · ${horaDelDia(canje.canjeadoEn)} h` : ""}
            </p>
            {canje.tucusPorCanje && (
              <p className="mt-1 text-sm font-semibold">
                Se le descontaron {canje.tucusPorCanje.toLocaleString("es-AR")} Tucus de tu local
              </p>
            )}
          </ResultadoEnMostrador>
          <Link href={RUTA} className={BOTON_PRINCIPAL}>
            Canjear otro
          </Link>
          <p className="text-center text-sm leading-relaxed text-slate-500">
            ¿Te equivocaste? Tenés 24 horas para anularlo desde{" "}
            <Link href="/negocios/panel/canjes" className="font-semibold text-[#145ACB]">
              Canjes
            </Link>
            .
          </p>
        </div>
      </>
    );
  }

  const veredicto = await veredictoDeConfirmacion(
    canje,
    { usuarioId: sesion.id, comercio },
    ahora,
  );

  // ----------------------------------------------------------- No se puede
  if (!veredicto.ok) {
    const motivo = textoDeNoConfirmar(veredicto.motivo);
    // «Ajeno» no puede salir acá —el canje ya se buscó entre los de este
    // local—, pero si saliera no se muestra de qué cupón era.
    const mostrarCupon =
      veredicto.motivo !== "ajeno" && veredicto.motivo !== "propio";

    return (
      <>
        <AlTope clave={`no:${canje.id}:${veredicto.motivo}`} />
        <EncabezadoDePantalla titulo="" volverA={RUTA} />
        <h1 className="sr-only">No se puede canjear</h1>
        <div className={COLUMNA}>
          <ResultadoEnMostrador tono="error" titulo={motivo.titulo}>
            <p className="text-sm">{motivo.texto}</p>
          </ResultadoEnMostrador>
          {mostrarCupon && (
            <Tarjeta>
              <Cupon canje={canje}>
                <p className="mt-3 text-sm text-slate-600">
                  Vecino:{" "}
                  <strong className="font-semibold text-[#102641]">{canje.vecino}</strong>
                </p>
              </Cupon>
            </Tarjeta>
          )}
          <Link href={RUTA} className={BOTON_PRINCIPAL}>
            Canjear otro
          </Link>
        </div>
      </>
    );
  }

  // ------------------------------------------------------------- Confirmar
  return (
    <>
      <AlTope clave={`confirmar:${canje.id}:${clave}`} />
      <EncabezadoDePantalla titulo="Vas a canjear" volverA={RUTA} />
      <div className={COLUMNA}>
        {aviso && <Aviso tono="advertencia">{aviso}</Aviso>}
        <Tarjeta>
          <Cupon canje={canje}>
            <dl className="mt-4 grid grid-cols-2 divide-x divide-slate-200/70 rounded-2xl bg-[#F3F5F9]">
              <div className="px-4 py-2.5">
                <dt className="text-xs text-slate-500">Vecino</dt>
                <dd className="truncate text-lg font-semibold text-[#102641]">{canje.vecino}</dd>
              </div>
              <div className="px-4 py-2.5">
                <dt className="text-xs text-slate-500">El código vence en</dt>
                <dd className="text-lg font-semibold text-[#102641]">
                  <CuentaRegresiva
                    key={canje.id}
                    restanteMs={canje.expiraEn.getTime() - ahora.getTime()}
                  />
                </dd>
              </div>
            </dl>
            {canje.tucusPorCanje && (
              <p className="mt-3 rounded-2xl bg-[#FFF8CC] px-4 py-3 text-sm leading-snug text-[#102641]">
                Este cupón se paga con Tucus: al confirmar se le descuentan{" "}
                <strong className="font-bold">{canje.tucusPorCanje.toLocaleString("es-AR")} Tucus</strong> de tu local.
              </p>
            )}
          </Cupon>

          <form action={confirmarCanje.bind(null, canje.id)} className="mt-4">
            <BotonEnvio ancho textoEnviando="Confirmando…" className={BOTON_GRANDE}>
              Confirmar canje
            </BotonEnvio>
          </form>
        </Tarjeta>

        <p className="text-center">
          <Link
            href={RUTA}
            className="inline-block px-4 py-2 text-sm font-medium text-slate-500 hover:text-[#102641]"
          >
            Cancelar
          </Link>
        </p>
      </div>
    </>
  );
}
