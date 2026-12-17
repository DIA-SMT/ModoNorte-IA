import { notFound, redirect } from "next/navigation";

import { FilaDeCupon } from "@/components/tucus/app/cupones";
import { etiquetaDePrecio } from "@/components/tucus/app/precio-en-tucus";
import {
  colorDeLocal,
  CurvasMunicipales,
  EncabezadoDePantalla,
  FilaDeMovimiento,
  formatearNumero,
  Tarjeta,
  TituloDeBloque,
} from "@/components/tucus/billetera";
import { cuponesConTucusDelLocal, obtenerComercioPublico } from "@/lib/consultas-publicas";
import { enlaceTelefono } from "@/lib/contacto";
import { cuposSiSonPocos } from "@/lib/cupones";
import { destinoSegunRol } from "@/lib/destinos";
import { RUBROS, ubicacionDeLocal } from "@/lib/etiquetas";
import { textoHasta } from "@/lib/fechas";
import { requerirSesion } from "@/lib/session";
import { formatearWhatsapp, linkWhatsapp, mensajeConsultaComercio } from "@/lib/whatsapp";
import { textoDeRegla, textoDeVisita } from "@/lib/tucus";
import { libretaEnLocal } from "@/lib/tucus-datos";

export const metadata = { title: "Mis Tucus en un local" };

export const dynamic = "force-dynamic";

/**
 * Los Tucus de una persona en un local: la tarjeta con el saldo, la regla,
 * dónde queda y cómo contactarlo, sus beneficios y cada movimiento. Todo
 * dentro de la app: la ficha del local ya no manda a la página del sitio.
 */
export default async function MisTucusEnUnLocal({
  params,
}: {
  params: Promise<{ comercioId: string }>;
}) {
  const [sesion, { comercioId }] = await Promise.all([requerirSesion(), params]);
  if (sesion.rol === "ADMIN") redirect(destinoSegunRol(sesion.rol));

  const libreta = await libretaEnLocal(sesion.id, comercioId);
  if (!libreta) notFound();
  const { comercio, saldo, regla, movimientos } = libreta;
  const ahora = new Date();
  const color = colorDeLocal(comercio.id);
  // La ficha pública del local (sólo si está aprobado): horarios, contacto y beneficios.
  const [ficha, conTucus] = await Promise.all([
    obtenerComercioPublico(comercio.slug),
    cuponesConTucusDelLocal(comercio.id, sesion.id, ahora),
  ]);
  // Primero los que se canjean con Tucus de acá, después los de regalo.
  const cupones = ficha ? [...conTucus, ...ficha.cupones] : [];
  const whatsapp = ficha?.whatsapp && /^\d{8,15}$/.test(ficha.whatsapp) ? ficha.whatsapp : null;
  const telefono = enlaceTelefono(ficha?.telefono);

  return (
    <>
      <div style={{ backgroundColor: color }} className="relative overflow-hidden pb-14 text-white lg:rounded-[28px] lg:pb-16">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -bottom-24 size-72 rounded-full border-[36px] border-white/10"
        />
        <EncabezadoDePantalla titulo="" volverA="/mis-tucus/locales" oscuro />
        <div className="relative px-6 lg:px-10">
          <h1 className="text-2xl leading-tight font-bold break-words">{comercio.nombre}</h1>
          <p className="mt-6 flex items-baseline gap-2">
            <span className="text-6xl leading-none font-bold tabular-nums">{formatearNumero(saldo)}</span>
            <span className="text-lg font-semibold text-white/85">TUCUS</span>
          </p>
          <p className="mt-2 text-sm text-white/85">Son de este local y se usan acá.</p>
        </div>
        <CurvasMunicipales className="lg:hidden" />
        <CurvasMunicipales fondo={color} className="hidden opacity-90 lg:block" />
      </div>

      <div className="space-y-7 px-5 pt-5 lg:px-0 lg:pt-8 xl:grid xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start xl:gap-8 xl:space-y-0">
        <Tarjeta className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Comprando</p>
            <p className="mt-1 font-semibold text-[#102641]">{textoDeRegla(regla)}</p>
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Visitando</p>
            <p className="mt-1 font-semibold text-[#102641]">{textoDeVisita(regla)}</p>
          </div>
          {ficha && (
            <div className="col-span-2 space-y-1.5 border-t border-slate-100 pt-4 text-sm text-slate-600">
              <p>
                <span className="font-semibold text-[#102641]">{RUBROS[ficha.rubro]}</span> ·{" "}
                {ubicacionDeLocal(ficha.planta, ficha.numeroLocal)}
              </p>
              {ficha.horarios && <p>Horarios: {ficha.horarios}</p>}
              {ficha.descripcion && <p className="leading-relaxed">{ficha.descripcion}</p>}
              {(whatsapp || telefono) && (
                <p className="flex flex-wrap gap-2 pt-1">
                  {whatsapp && (
                    <a
                      href={linkWhatsapp(whatsapp, mensajeConsultaComercio(ficha.nombre))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-[#EAF7F3] px-3 py-1.5 font-semibold text-[#087350]"
                    >
                      WhatsApp {formatearWhatsapp(whatsapp)}
                    </a>
                  )}
                  {telefono && (
                    <a href={telefono.href} className="rounded-full bg-[#145ACB]/10 px-3 py-1.5 font-semibold text-[#145ACB]">
                      Llamar {telefono.texto}
                    </a>
                  )}
                </p>
              )}
            </div>
          )}
        </Tarjeta>

        {ficha && cupones.length > 0 && (
          <section className="xl:col-start-1">
            <TituloDeBloque>Beneficios del local</TituloDeBloque>
            <ul className="space-y-3">
              {cupones.map((cupon) => {
                const pocos = cuposSiSonPocos(cupon);
                return (
                  <FilaDeCupon
                    key={cupon.id}
                    href={`/mis-tucus/beneficios/${cupon.id}`}
                    sello={cupon.sello}
                    titulo={cupon.titulo}
                    etiqueta={etiquetaDePrecio(cupon.tucusPorCanje, saldo)}
                    local={ficha.nombre}
                    dato={
                      pocos !== null
                        ? pocos === 1
                          ? "¡Queda 1!"
                          : `¡Quedan ${pocos}!`
                        : cupon.diasYHorarios?.trim() || textoHasta(cupon.vigenteHasta, ahora)
                    }
                  />
                );
              })}
            </ul>
          </section>
        )}

        <section className="xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <TituloDeBloque>Movimientos</TituloDeBloque>
          <Tarjeta className="py-1">
            {movimientos.length === 0 ? (
              <p className="py-4 text-sm text-slate-600">Todavía no hay movimientos en este local.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {movimientos.map((m) => (
                  <FilaDeMovimiento key={m.id} movimiento={m} ahora={ahora} conLocal={false} />
                ))}
              </ul>
            )}
          </Tarjeta>
        </section>
      </div>
    </>
  );
}
