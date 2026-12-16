"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { cn } from "@/lib/cn";

/*
  El emblema de los Tucus (una pieza redonda de dos lados), en 3D y sin
  bibliotecas: dos caras (imágenes) y un canto
  hecho de franjas, armados con transformaciones CSS.

  La orientación se guarda en un cuaternión y se aplica como `matrix3d`. Así
  se puede girar hacia cualquier lado sin que los ejes se traben: cada arrastre
  gira la moneda alrededor del eje perpendicular al movimiento, en el plano de
  la pantalla, como una bola que se empuja con el dedo.

  Cada cuadro se escribe directo en el DOM (no pasa por React): sólo el lado
  que se ve —cara o ceca— vuelve como estado, para los botones.
*/

type Cuaternion = [w: number, x: number, y: number, z: number];
type Vector = [number, number, number];
/** Matriz de rotación 3×3, por filas. */
type Matriz = [number, number, number, number, number, number, number, number, number];

/** Franjas del canto: con 72 el borde ya se ve redondo. */
const FRANJAS = 72;
/** Radianes por píxel arrastrado. */
const SENSIBILIDAD = 0.0105;
/** Vuelta sola cuando nadie la toca, en radianes por milisegundo (~1 vuelta cada 24 s). */
const GIRO_SOLO = 0.00026;
/** Tras soltarla, cuánto espera antes de volver a girar sola. */
const ESPERA_PARA_GIRAR = 2600;
/** Cuánto dura la inercia: el giro cae a 1/e en este tiempo. */
const FRENADO = 420;

/** La luz viene de arriba a la izquierda, un poco de frente. */
const LUZ: Vector = normalizar([-0.38, -0.56, 0.74]);

/** Inclinación de arranque: así se nota el volumen antes de tocarla. */
const INICIAL = multiplicar(
  desdeEje([1, 0, 0], 0.22),
  desdeEje([0, 1, 0], -0.5),
);
const CARA: Cuaternion = [1, 0, 0, 0];
const CECA: Cuaternion = desdeEje([0, 1, 0], Math.PI);

function normalizar(v: Vector): Vector {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}

function desdeEje(eje: Vector, angulo: number): Cuaternion {
  const [x, y, z] = normalizar(eje);
  const s = Math.sin(angulo / 2);
  return [Math.cos(angulo / 2), x * s, y * s, z * s];
}

function multiplicar(a: Cuaternion, b: Cuaternion): Cuaternion {
  const [aw, ax, ay, az] = a;
  const [bw, bx, by, bz] = b;
  return [
    aw * bw - ax * bx - ay * by - az * bz,
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
  ];
}

function unitario(q: Cuaternion): Cuaternion {
  const n = Math.hypot(...q) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/** Interpolación esférica: el camino más corto entre dos orientaciones. */
function interpolar(a: Cuaternion, b: Cuaternion, t: number): Cuaternion {
  let punto = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  let destino = b;
  if (punto < 0) {
    punto = -punto;
    destino = [-b[0], -b[1], -b[2], -b[3]];
  }
  if (punto > 0.9995) {
    return unitario([
      a[0] + (destino[0] - a[0]) * t,
      a[1] + (destino[1] - a[1]) * t,
      a[2] + (destino[2] - a[2]) * t,
      a[3] + (destino[3] - a[3]) * t,
    ]);
  }
  const theta = Math.acos(punto);
  const s = Math.sin(theta);
  const ka = Math.sin((1 - t) * theta) / s;
  const kb = Math.sin(t * theta) / s;
  return [
    a[0] * ka + destino[0] * kb,
    a[1] * ka + destino[1] * kb,
    a[2] * ka + destino[2] * kb,
    a[3] * ka + destino[3] * kb,
  ];
}

function matriz([w, x, y, z]: Cuaternion): Matriz {
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y),
  ];
}

/** `matrix3d` va por columnas. */
function aCss(m: Matriz): string {
  const f = (n: number) => n.toFixed(5);
  return `matrix3d(${f(m[0])},${f(m[3])},${f(m[6])},0,${f(m[1])},${f(m[4])},${f(m[7])},0,${f(m[2])},${f(m[5])},${f(m[8])},0,0,0,0,1)`;
}

const punto = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const columna = (m: Matriz, c: 0 | 1 | 2): Vector =>
  c === 0 ? [m[0], m[3], m[6]] : c === 1 ? [m[1], m[4], m[7]] : [m[2], m[5], m[8]];
const suave = (t: number) => 1 - Math.pow(1 - t, 3);

interface Animacion {
  desde: Cuaternion;
  hasta: Cuaternion;
  inicio: number;
  duracion: number;
}

export function MonedaTucus({ className }: { className?: string }) {
  const escenario = useRef<HTMLDivElement>(null);
  const moneda = useRef<HTMLDivElement>(null);
  const brilloCara = useRef<HTMLDivElement>(null);
  const brilloCeca = useRef<HTMLDivElement>(null);
  const franjas = useRef<(HTMLSpanElement | null)[]>([]);

  const [lado, setLado] = useState<"cara" | "ceca">("cara");
  const [tocada, setTocada] = useState(false);

  // Todo lo que cambia cuadro a cuadro vive en una ref, no en el estado.
  const motor = useRef({
    q: INICIAL,
    giro: [0, 0, 0] as Vector, // velocidad angular: eje × rad/ms
    arrastre: null as null | { x: number; y: number; t: number; id: number },
    ultimoToque: -Infinity,
    animacion: null as Animacion | null,
    visible: false,
    quieta: false, // prefers-reduced-motion
    lado: "cara" as "cara" | "ceca",
    pedir: () => {},
  });

  useEffect(() => {
    const m = motor.current;
    const medios = window.matchMedia("(prefers-reduced-motion: reduce)");
    m.quieta = medios.matches;
    const alCambiar = () => {
      m.quieta = medios.matches;
      m.pedir();
    };
    medios.addEventListener("change", alCambiar);

    let cuadro = 0;
    let antes = 0;

    const dibujar = () => {
      const r = matriz(m.q);
      if (moneda.current) moneda.current.style.transform = aCss(r);

      // Luz sobre cada cara: sombra según cuánto mira a la luz, y un brillo
      // que se desliza a medida que se inclina.
      const ex = columna(r, 0);
      const ey = columna(r, 1);
      const normal = columna(r, 2);
      const caras: [HTMLDivElement | null, number][] = [
        [brilloCara.current, 1],
        [brilloCeca.current, -1],
      ];
      for (const [el, signo] of caras) {
        if (!el) continue;
        const n: Vector = [normal[0] * signo, normal[1] * signo, normal[2] * signo];
        const h: Vector = [LUZ[0] - n[0], LUZ[1] - n[1], LUZ[2] - n[2]];
        // La ceca está dada vuelta sobre el eje vertical: su «x» es la contraria.
        const u = punto(h, ex) * signo;
        const v = punto(h, ey);
        const luz = punto(n, LUZ);
        el.style.setProperty("--bx", `${50 + u * 62}%`);
        el.style.setProperty("--by", `${50 + v * 62}%`);
        el.style.setProperty("--sombra", Math.min(0.62, Math.max(0, 0.5 * (0.85 - luz))).toFixed(3));
        el.style.setProperty("--brillo", Math.max(0, luz).toFixed(3));
      }

      // Canto: cada franja se aclara si mira a la luz.
      for (let i = 0; i < FRANJAS; i++) {
        const el = franjas.current[i];
        if (!el) continue;
        const a = (i / FRANJAS) * Math.PI * 2;
        const s = Math.sin(a);
        const c = Math.cos(a);
        const nf: Vector = [s * ex[0] - c * ey[0], s * ex[1] - c * ey[1], s * ex[2] - c * ey[2]];
        const d = punto(nf, LUZ);
        const l = 24 + 44 * Math.max(0, d) + 18 * Math.pow(Math.max(0, d), 12);
        el.style.setProperty("--l", `${l.toFixed(1)}%`);
      }

      const nuevo = normal[2] >= 0 ? "cara" : "ceca";
      if (nuevo !== m.lado) {
        m.lado = nuevo;
        setLado(nuevo);
      }
    };

    const paso = (ahora: number) => {
      cuadro = 0;
      const dt = Math.min(48, antes ? ahora - antes : 16);
      antes = ahora;
      let sigue = false;

      if (m.animacion) {
        const a = m.animacion;
        const t = Math.min(1, (ahora - a.inicio) / a.duracion);
        m.q = interpolar(a.desde, a.hasta, suave(t));
        if (t < 1) sigue = true;
        else m.animacion = null;
      } else if (!m.arrastre) {
        const velocidad = Math.hypot(...m.giro);
        if (velocidad > 0.00002 && !m.quieta) {
          m.q = unitario(multiplicar(desdeEje(m.giro, velocidad * dt), m.q));
          const freno = Math.exp(-dt / FRENADO);
          m.giro = [m.giro[0] * freno, m.giro[1] * freno, m.giro[2] * freno];
          sigue = true;
        } else {
          m.giro = [0, 0, 0];
        }
        // Gira sola, despacio, mientras se la ve y nadie la toca.
        const libre = ahora - m.ultimoToque > ESPERA_PARA_GIRAR;
        if (libre && m.visible && !m.quieta) {
          const entrada = Math.min(1, (ahora - m.ultimoToque - ESPERA_PARA_GIRAR) / 1500);
          m.q = unitario(multiplicar(desdeEje([0, 1, 0], GIRO_SOLO * entrada * dt), m.q));
          sigue = true;
        } else if (!libre && m.visible && !m.quieta) {
          sigue = true; // para retomar el giro cuando se cumpla la espera
        }
      }

      dibujar();
      if (sigue && m.visible) cuadro = requestAnimationFrame(paso);
      else antes = 0;
    };

    m.pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(paso);
    };

    const observador = new IntersectionObserver(
      (entradas) => {
        m.visible = entradas.some((e) => e.isIntersecting);
        if (m.visible) m.pedir();
      },
      { threshold: 0.05 },
    );
    if (escenario.current) observador.observe(escenario.current);

    dibujar();
    return () => {
      observador.disconnect();
      medios.removeEventListener("change", alCambiar);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, []);

  const tocar = () => {
    const m = motor.current;
    m.ultimoToque = performance.now();
    m.animacion = null;
    if (!tocada) setTocada(true);
  };

  const girar = (dx: number, dy: number) => {
    const m = motor.current;
    const angulo = Math.hypot(dx, dy) * SENSIBILIDAD;
    if (angulo === 0) return;
    m.q = unitario(multiplicar(desdeEje([-dy, dx, 0], angulo), m.q));
  };

  const alApretar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const m = motor.current;
    tocar();
    m.giro = [0, 0, 0];
    m.arrastre = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    m.pedir();
  };

  const alMover = (e: PointerEvent<HTMLDivElement>) => {
    const m = motor.current;
    const a = m.arrastre;
    if (!a || a.id !== e.pointerId) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    const dt = Math.max(1, e.timeStamp - a.t);
    girar(dx, dy);
    // Velocidad para la inercia, suavizada con la anterior.
    const v = (Math.hypot(dx, dy) * SENSIBILIDAD) / dt;
    const eje = normalizar([-dy, dx, 0]);
    m.giro = [
      m.giro[0] * 0.3 + eje[0] * v * 0.7,
      m.giro[1] * 0.3 + eje[1] * v * 0.7,
      m.giro[2] * 0.3 + eje[2] * v * 0.7,
    ];
    m.arrastre = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
    m.ultimoToque = performance.now();
    m.pedir();
  };

  const alSoltar = (e: PointerEvent<HTMLDivElement>) => {
    const m = motor.current;
    if (!m.arrastre || m.arrastre.id !== e.pointerId) return;
    // Si el dedo se quedó quieto antes de soltar, no hay envión.
    if (e.timeStamp - m.arrastre.t > 90) m.giro = [0, 0, 0];
    m.arrastre = null;
    m.ultimoToque = performance.now();
    m.pedir();
  };

  const ir = (hasta: Cuaternion) => {
    const m = motor.current;
    tocar();
    m.giro = [0, 0, 0];
    m.animacion = {
      desde: m.q,
      hasta,
      inicio: performance.now(),
      duracion: m.quieta ? 1 : 900,
    };
    // La espera para volver a girar sola corre desde que termina el viaje.
    m.ultimoToque = performance.now() + 900;
    m.pedir();
  };

  const conTeclado = (e: KeyboardEvent<HTMLDivElement>) => {
    const paso = 0.26 / SENSIBILIDAD; // ~15° por tecla
    const teclas: Record<string, [number, number]> = {
      ArrowLeft: [-paso, 0],
      ArrowRight: [paso, 0],
      ArrowUp: [0, -paso],
      ArrowDown: [0, paso],
    };
    const t = teclas[e.key];
    if (!t) return;
    e.preventDefault();
    tocar();
    motor.current.giro = [0, 0, 0];
    girar(t[0], t[1]);
    motor.current.pedir();
  };

  return (
    <div className={cn("flex flex-col items-center", className)}>
      <div
        ref={escenario}
        role="img"
        tabIndex={0}
        aria-roledescription="emblema que se puede girar"
        aria-label="El emblema de los Tucus. De un lado, la Casa Histórica bajo el Sol de Mayo, con los cerros detrás; del otro, el edificio del Mercado del Norte con su reloj, la palabra TUCUS y una corona de laureles. Con las flechas del teclado se lo gira."
        onPointerDown={alApretar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onKeyDown={conTeclado}
        className="moneda-escenario relative cursor-grab touch-none select-none rounded-full outline-offset-8 active:cursor-grabbing"
      >
        {/* Sombra abajo, para que no flote en la nada. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[16%] left-1/2 h-[12%] w-[80%] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(0_0_0/0.5),transparent)]"
        />

        <div ref={moneda} className="moneda" style={{ transform: aCss(matriz(INICIAL)) }}>
          {Array.from({ length: FRANJAS }, (_, i) => (
            <span
              key={i}
              ref={(el) => {
                franjas.current[i] = el;
              }}
              className="moneda-franja"
              style={{ "--a": `${(i * 360) / FRANJAS}deg` } as CSSProperties}
            />
          ))}

          <div className="moneda-cara">
            {/* eslint-disable-next-line @next/next/no-img-element -- dentro de una transformación 3D, una imagen simple */}
            <img src="/tucus/tucus-cara.webp" alt="" draggable={false} width={800} height={800} />
            <div ref={brilloCara} className="moneda-brillo" />
          </div>
          <div className="moneda-cara moneda-ceca">
            {/* eslint-disable-next-line @next/next/no-img-element -- ídem */}
            <img src="/tucus/tucus-ceca.webp" alt="" draggable={false} width={800} height={800} />
            <div ref={brilloCeca} className="moneda-brillo" />
          </div>
        </div>
      </div>

      <p
        aria-hidden="true"
        className={cn(
          "mt-14 flex items-center gap-2 text-sm text-white/55 transition-opacity duration-700",
          tocada && "opacity-0",
        )}
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 12a8 8 0 0 1 14.3-4.9M20 12a8 8 0 0 1-14.3 4.9" strokeLinecap="round" />
          <path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Arrastralo para girarlo hacia cualquier lado
      </p>

      <div
        role="group"
        aria-label="Qué lado mostrar"
        className="mt-5 inline-flex rounded-full bg-white/10 p-1 ring-1 ring-white/15"
      >
        {(
          [
            ["cara", "Frente", CARA],
            ["ceca", "Dorso", CECA],
          ] as const
        ).map(([valor, texto, hasta]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={lado === valor}
            onClick={() => ir(hasta)}
            className={cn(
              "rounded-full px-5 py-2 text-sm font-semibold transition-colors",
              lado === valor
                ? "bg-acento-400 text-tinta-950"
                : "text-white/75 hover:text-white",
            )}
          >
            {texto}
          </button>
        ))}
      </div>
    </div>
  );
}
