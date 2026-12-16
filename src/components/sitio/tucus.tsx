import Link from "next/link";

import { Revelar, TituloRevelado } from "@/components/movimiento/revelar";
import { MonedaTucus } from "@/components/sitio/moneda-tucus";

/*
  Presentación de los Tucus, los puntos de cada local de MODO NORTE+. El
  emblema se gira con el dedo o el mouse. A propósito, los textos no hablan de
  «moneda»: los Tucus no son dinero, son puntos que cada local da a sus
  clientes. Cuentan sólo lo que la plataforma ya hace (compras, visitas y
  registro auditado) y anuncian los beneficios como próximos.
*/

const DATOS = [
  {
    cifra: "QR",
    titulo: "Escaneás en la caja",
    texto:
      "Cada local tiene su QR de los Tucus en el mostrador. Lo escaneás con el celular cuando pagás.",
  },
  {
    cifra: "$",
    titulo: "El local te carga tu compra",
    texto:
      "Los Tucus salen del importe y de la regla de cada local, por ejemplo 1 Tucu cada $1.000. Te llega el aviso al momento.",
  },
  {
    cifra: "+",
    titulo: "También por visitarlo",
    texto: "Aunque no compres, el local te puede cargar la visita, una por día.",
  },
  {
    cifra: "100%",
    titulo: "Todos registrados",
    texto:
      "Cada movimiento queda firmado en un registro que la Municipalidad audita, para que nadie los junte con trampa.",
  },
];

export function Tucus() {
  return (
    <section
      id="tucus"
      className="relative overflow-hidden bg-tinta-950 py-28 text-white sm:py-36"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-0 h-[46rem] w-[46rem] translate-x-1/4 -translate-y-1/2 rounded-full bg-municipal-500/20 blur-[140px]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-20 px-5 sm:px-8 lg:grid-cols-[1fr_auto] lg:gap-16">
        <div className="max-w-xl">
          <Revelar>
            <p className="volanta text-acento-400">Los puntos de cada local</p>
          </Revelar>
          <TituloRevelado
            texto="Conocé los Tucus"
            enfasis={["Tucus"]}
            className="titulo mt-5 text-5xl text-white sm:text-6xl"
          />
          <Revelar demora={200}>
            <p className="mt-7 text-lg leading-relaxed text-white/70">
              Los Tucus son los puntos que te dan los locales de MODO NORTE+
              cuando les comprás. Cada local tiene los suyos: los que juntás en
              la carnicería son de la carnicería, y los de la librería, de la
              librería. Muy pronto vas a poder usarlos por beneficios en el
              mismo local.
            </p>
          </Revelar>

          <ul className="mt-10 space-y-6">
            {DATOS.map((d, i) => (
              <Revelar
                como="li"
                key={d.titulo}
                demora={300 + i * 120}
                className="flex gap-5"
              >
                <span className="titulo w-20 shrink-0 text-3xl text-acento-400">
                  {d.cifra}
                </span>
                <span>
                  <span className="block font-semibold text-white">
                    {d.titulo}
                  </span>
                  <span className="mt-1 block leading-relaxed text-white/60">
                    {d.texto}
                  </span>
                </span>
              </Revelar>
            ))}
          </ul>

          <Revelar demora={700}>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link
                href="/mis-tucus"
                className="rounded-full bg-acento-400 px-6 py-3 font-semibold text-tinta-950 transition-transform hover:-translate-y-0.5"
              >
                Ver mis Tucus
              </Link>
              <p className="text-sm text-white/50">
                No son dinero: no se compran, no se venden ni se pasan a otra persona.
              </p>
            </div>
          </Revelar>
        </div>

        <Revelar modo="foco" demora={150} className="justify-self-center">
          <MonedaTucus />
          <dl className="mx-auto mt-8 grid max-w-md grid-cols-2 gap-6 text-sm">
            <div>
              <dt className="volanta text-acento-400">Frente</dt>
              <dd className="mt-2 leading-relaxed text-white/65">
                La Casa Histórica, bajo el Sol de Mayo.
              </dd>
            </div>
            <div>
              <dt className="volanta text-acento-400">Dorso</dt>
              <dd className="mt-2 leading-relaxed text-white/65">
                El Mercado del Norte, con su reloj en la esquina.
              </dd>
            </div>
          </dl>
        </Revelar>
      </div>
    </section>
  );
}
