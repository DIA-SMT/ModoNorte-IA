import { Revelar } from "@/components/movimiento/revelar";

interface Props {
  titulo?: string;
  funciones: {
    nombre: string;
    texto: string;
    /**
     * Si ya se puede usar o todavía no. Sin marca, la tarjeta no dice nada:
     * es el caso de las páginas que describen una sección entera.
     */
    estado?: "hoy" | "proximamente";
  }[];
  columnas?: 2 | 3;
}

/** Grilla numerada con lo que ofrece cada espacio de MODO NORTE+. */
export function Funciones({ titulo, funciones, columnas = 2 }: Props) {
  return (
    <section>
      {titulo && (
        <Revelar>
          <h2 className="titulo text-4xl text-tinta-900">{titulo}</h2>
        </Revelar>
      )}
      <ul
        className={
          "mt-8 grid gap-px overflow-hidden rounded-3xl bg-tinta-900/10 sm:grid-cols-2 " +
          (columnas === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4")
        }
      >
        {funciones.map((f, i) => (
          <Revelar
            como="li"
            key={f.nombre}
            demora={i * 80}
            className="group bg-white p-7 transition-colors duration-500 hover:bg-papel-100"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="titulo text-2xl text-papel-300 transition-colors duration-500 group-hover:text-municipal-500">
                0{i + 1}
              </span>
              {f.estado && (
                <span
                  className={
                    "rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap " +
                    (f.estado === "hoy"
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-papel-100 text-slate-600")
                  }
                >
                  {f.estado === "hoy" ? "Disponible hoy" : "Próximamente"}
                </span>
              )}
            </div>
            <h3 className="mt-5 font-semibold text-tinta-900">{f.nombre}</h3>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-slate-600">
              {f.texto}
            </p>
          </Revelar>
        ))}
      </ul>
    </section>
  );
}
