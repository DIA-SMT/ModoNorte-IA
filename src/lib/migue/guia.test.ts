import { describe, expect, it } from "vitest";
import { APPS, APPS_MIGUE, appDeRuta, enlacesDeLaApp, guiaDeLaApp, PANTALLAS, pantallaDe, pantallaPorId } from "./guia";
import { LARGO_MAXIMO_INTERNO, tieneDatoPersonal } from "./limites";

describe("la guía de Migue en las apps", () => {
  it("cada pantalla tiene un id que entra en el registro (CHECK de consultas_migue) y no se repite", () => {
    const ids = PANTALLAS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]{0,39}$/);
  });

  it("cada pantalla trae al menos una pregunta escrita, corta y sin datos personales", () => {
    for (const p of PANTALLAS) {
      expect(p.preguntas.length, p.id).toBeGreaterThan(0);
      for (const q of p.preguntas) {
        expect(q.pregunta.length).toBeLessThanOrEqual(LARGO_MAXIMO_INTERNO);
        expect(tieneDatoPersonal(q.respuesta), q.pregunta).toBe(false);
      }
    }
  });

  it.each([
    ["/", null],
    ["/beneficios", null],
    ["/ingresar", null],
    ["/mis-tucus", "tucus-inicio"],
    ["/mis-tucus/escanear", "tucus-escanear"],
    ["/mis-tucus/caja/abc", "tucus-escanear"],
    ["/mis-tucus/beneficios/123", "tucus-beneficios"],
    ["/mis-cupones/123", "tucus-cupones"],
    ["/mis-tucus/local/123", "tucus-locales"],
    ["/negocios/panel", "local-inicio"],
    ["/negocios/panel/visita", "local-caja"],
    ["/negocios/panel/cupones/nuevo", "local-nuevo-cupon"],
    ["/negocios/panel/cupones/123", "local-cupones"],
    ["/negocios/panel/tucus", "local-regla"],
    ["/negocios/panel/movimiento", "local-movimiento"],
    ["/admin", "admin-resumen"],
    ["/admin/tucus/locales/1", "admin-tucus"],
    ["/negocios", null],
    ["/administracion-falsa", null],
  ])("%s → %s", (ruta, id) => {
    const app = appDeRuta(ruta);
    expect(app ? pantallaDe(app, ruta).id : null).toBe(id);
  });

  it("los enlaces de cada app son rutas de esa app (o la contraseña)", () => {
    for (const app of APPS_MIGUE) {
      for (const href of enlacesDeLaApp(app).keys()) expect(appDeRuta(href) === app || href === "/cuenta/clave", href).toBe(true);
    }
  });

  it("la guía para el prompt lleva todas las pantallas y no deja cerrar la etiqueta", () => {
    const g = guiaDeLaApp("local");
    expect(g.startsWith('<guia app="local">')).toBe(true);
    expect(g.endsWith("</guia>")).toBe(true);
    expect(g.match(/<\/guia>/g)).toHaveLength(1);
    for (const p of PANTALLAS.filter((x) => x.app === "local")) expect(g).toContain(`## ${p.nombre}`);
    expect(g).not.toContain("admin/comercios");
    expect(APPS.local.nombre).toBe("Mi local");
  });

  it("una pantalla que no existe no se inventa", () => {
    expect(pantallaPorId("no-existe")).toBeNull();
    expect(pantallaPorId(42)).toBeNull();
    expect(pantallaPorId("local-caja")?.nombre).toBe("Caja");
  });
});
