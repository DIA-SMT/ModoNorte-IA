import Image from "next/image";
import Link from "next/link";

const COLUMNAS = [
  {
    titulo: "El Mercado",
    enlaces: [
      { href: "/#historia", texto: "Historia" },
      { href: "/#nuevo-mercado", texto: "El nuevo mercado" },
      { href: "/#reinauguracion", texto: "Reinauguración" },
    ],
  },
  {
    titulo: "MODO NORTE+",
    enlaces: [
      { href: "/beneficios", texto: "Beneficios" },
      { href: "/locales", texto: "Locales" },
      { href: "/negocios", texto: "Negocios" },
      { href: "/datos", texto: "Datos" },
    ],
  },
];

export function Pie() {
  return (
    <footer className="trama-deco relative overflow-hidden bg-tinta-950 text-white">
      <div className="mx-auto max-w-7xl px-5 pt-20 pb-10 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <Image src="/logo.png" alt="" width={44} height={44} />
              <span className="text-sm leading-tight font-semibold">
                Municipalidad de
                <br />
                San Miguel de Tucumán
              </span>
            </div>
            <p className="mt-6 max-w-sm leading-relaxed text-white/55">
              Mercado del Norte — Mendoza y Maipú. Patrimonio Histórico de la
              Provincia de Tucumán (Ley 7.535).
            </p>
          </div>
          {COLUMNAS.map((col) => (
            <nav key={col.titulo} aria-label={col.titulo}>
              <p className="volanta text-white/40">{col.titulo}</p>
              <ul className="mt-5 space-y-3">
                {col.enlaces.map((e) => (
                  <li key={e.href}>
                    <Link
                      href={e.href}
                      className="text-white/75 transition-colors duration-300 hover:text-acento-400"
                    >
                      {e.texto}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <p
          aria-hidden="true"
          className="titulo mt-20 text-center text-[clamp(2rem,10vw,9.5rem)] leading-none whitespace-nowrap text-white/[0.06] select-none"
        >
          Mercado del Norte
        </p>

        <div className="mt-8 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-white/40 sm:flex-row sm:justify-between">
          <p>© 2026 Municipalidad de San Miguel de Tucumán</p>
          <p>Dirección de Inteligencia Artificial</p>
        </div>
      </div>
    </footer>
  );
}
