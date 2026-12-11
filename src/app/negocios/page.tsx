import type { Metadata } from "next";
import Link from "next/link";

import { Revelar } from "@/components/movimiento/revelar";
import { Funciones } from "@/components/plataforma/funciones";
import { MarcoPlataforma } from "@/components/plataforma/marco";

export const metadata: Metadata = {
  title: "MODO NORTE+ Negocios",
  description:
    "Para los comercios del Mercado del Norte: sumá tu local al directorio y publicá tus propios beneficios.",
};

/*
  Esta página es estática y tiene que seguir siéndolo: no lee la sesión ni la
  base. Por eso los dos botones son los mismos para todos —con o sin sesión,
  vecino o comerciante— y el que decide a dónde va cada uno es el servidor al
  recibir el clic: el middleware pide ingresar a quien no ingresó, `/negocios/
  alta` manda a su panel a quien ya tiene local, y `/negocios/panel` manda al
  alta a quien todavía no.
*/

const HERRAMIENTAS = [
  {
    nombre: "Marketing y promociones",
    texto:
      "Hoy: la ficha de tu local en el directorio y tus beneficios publicados en la aplicación ciudadana, con los cupos, la vigencia y las condiciones que definas. Más adelante, textos y piezas publicitarias.",
    estado: "hoy" as const,
  },
  {
    nombre: "Costos y rentabilidad",
    texto:
      "Calcular insumos, gastos, precios y márgenes. Simular descuentos antes de publicarlos.",
    estado: "proximamente" as const,
  },
  {
    nombre: "Fotografía con IA",
    texto:
      "Mejorar imágenes reales de productos y generar catálogos sin alterar engañosamente su apariencia.",
    estado: "proximamente" as const,
  },
  {
    nombre: "Clientes y opiniones",
    texto:
      "Organizar contactos autorizados, responder consultas y analizar comentarios y sugerencias.",
    estado: "proximamente" as const,
  },
  {
    nombre: "Gestión comercial",
    texto:
      "Registrar ventas e inventario, controlar stock y detectar oportunidades de mejora.",
    estado: "proximamente" as const,
  },
  {
    nombre: "Asistente y capacitación",
    texto:
      "Consultar a la IA sobre el negocio y aprender a usar las herramientas digitales.",
    estado: "proximamente" as const,
  },
];

/*
  Los pasos dicen lo que pasa HOY. El ingreso de siempre va a ser CiDiTuc,
  pero todavía no está habilitado; mientras tanto la cuenta de cada local la
  crea la Municipalidad. Como la página es estática no puede preguntar si
  CiDiTuc ya está prendido: el texto vale para los dos momentos, y cuando
  CiDiTuc esté conviene revisarlo.

  No lleva un correo ni un teléfono: el contacto de la Dirección lo define la
  Dirección, y un dato inventado acá sería peor que no ponerlo.
*/
const PASOS = [
  {
    titulo: "Pedís tu cuenta",
    texto:
      "Mientras el ingreso con CiDiTuc no esté habilitado, la cuenta de cada local la crea la Dirección de Inteligencia Artificial de la Municipalidad: te da el correo de ingreso y una clave temporal.",
  },
  {
    titulo: "Entrás y cargás tu local",
    texto:
      "Ingresás, cambiás la clave temporal por una tuya y completás la ficha: nombre, rubro, ubicación, horarios y contacto.",
  },
  {
    titulo: "La Municipalidad revisa",
    texto:
      "Verifica el alta antes de publicarla. Mientras tanto podés preparar tus cupones en borrador.",
  },
  {
    titulo: "Publicás tus beneficios",
    texto:
      "Con el alta aprobada, tu local aparece en el directorio y tus cupones salen cuando vos lo decidas.",
  },
];

export default function Negocios() {
  return (
    <MarcoPlataforma
      seccion="negocios"
      aviso="ninguno"
      volanta="MODO NORTE+ Negocios · Para comerciantes"
      titulo="Tecnología para crecer"
      enfasis={["crecer"]}
      bajada="Herramientas concretas para acompañar a quienes invierten y trabajan en el Mercado del Norte. Hoy podés sumar tu local al directorio y publicar tus propios beneficios; el resto llega por etapas. Vos conservás el control de tus precios, ofertas y decisiones."
    >
      <div className="space-y-20">
        <section
          aria-labelledby="titulo-sumate"
          className="trama-deco overflow-hidden rounded-3xl bg-tinta-950 p-7 text-white sm:p-12"
        >
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            <Revelar>
              <p className="volanta text-acento-400">Disponible hoy</p>
              <h2
                id="titulo-sumate"
                className="titulo mt-5 text-4xl sm:text-5xl"
              >
                Sumá tu local
              </h2>
              <p className="mt-5 max-w-md leading-relaxed text-white/70">
                Si tenés un comercio en el Mercado del Norte, sumalo. Es
                gratis, y cada local decide y financia sus propios beneficios.
                Hoy el primer paso es pedirle una cuenta a la Dirección de
                Inteligencia Artificial de la Municipalidad.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3">
                {/* Sin `prefetch`: son rutas con sesión, y precargarlas sólo
                    serviría para que el middleware redirija en vano. */}
                <Link
                  href="/negocios/alta"
                  prefetch={false}
                  className="rounded-full bg-acento-400 px-8 py-4 text-base font-semibold text-tinta-950 transition-all duration-500 ease-[var(--ease-salida)] hover:-translate-y-0.5 hover:bg-acento-300 focus-visible:outline-white"
                >
                  Cargar mi local
                </Link>
                <Link
                  href="/negocios/panel"
                  prefetch={false}
                  className="rounded-full border border-white/30 px-8 py-4 text-base font-semibold text-white transition-colors duration-500 hover:bg-white/10 focus-visible:outline-white"
                >
                  Entrar a mi panel
                </Link>
              </div>
              <p className="mt-5 text-sm text-white/50">
                Te vamos a pedir que ingreses con la cuenta que te dio la
                Municipalidad.
              </p>
            </Revelar>

            <ol className="space-y-7">
              {PASOS.map((paso, i) => (
                <Revelar
                  como="li"
                  key={paso.titulo}
                  demora={i * 110}
                  className="flex gap-5"
                >
                  <span
                    aria-hidden="true"
                    className="titulo grid size-12 shrink-0 place-items-center rounded-full bg-acento-400 text-xl text-tinta-950"
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="titulo text-2xl">{paso.titulo}</h3>
                    <p className="mt-2 leading-relaxed text-white/65">
                      {paso.texto}
                    </p>
                  </div>
                </Revelar>
              ))}
            </ol>
          </div>
        </section>

        <Funciones
          titulo="Seis herramientas"
          funciones={HERRAMIENTAS}
          columnas={3}
        />
      </div>
    </MarcoPlataforma>
  );
}
