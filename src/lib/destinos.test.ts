import { describe, expect, it } from "vitest";

import { ROLES } from "@/lib/auth/token";
import {
  destinoParaCambiarClave,
  destinoPropio,
  destinoSegunRol,
  destinoTrasIngreso,
  esRutaInternaSegura,
  rolPuedeEntrar,
  zonaDe,
} from "@/lib/destinos";

/**
 * A dónde va cada quien, y qué `volverA` se acepta.
 *
 * Lo segundo es seguridad: el `volverA` viaja en la URL de ingreso y lo
 * escribe cualquiera. Cada caso de «no acepta» es una forma conocida de armar
 * un link que empieza con la dirección de la Municipalidad y termina en otro
 * sitio.
 */

describe("destinoSegunRol", () => {
  it("manda a cada rol a su pantalla", () => {
    expect(destinoSegunRol("ADMIN")).toBe("/admin");
    expect(destinoSegunRol("COMERCIANTE")).toBe("/negocios/panel");
    expect(destinoSegunRol("VECINO")).toBe("/beneficios");
  });

  it("cada rol puede entrar a su propio destino", () => {
    // Si no, el middleware lo rebotaría de su destino a su destino, para
    // siempre.
    for (const rol of ROLES) {
      expect(rolPuedeEntrar(rol, zonaDe(destinoSegunRol(rol)))).toBe(true);
    }
  });
});

describe("zonaDe", () => {
  it("el panel municipal", () => {
    expect(zonaDe("/admin")).toBe("admin");
    expect(zonaDe("/admin/comercios/7")).toBe("admin");
  });

  it("el panel del comerciante", () => {
    expect(zonaDe("/negocios/panel")).toBe("comerciante");
    expect(zonaDe("/negocios/panel/cupones/nuevo")).toBe("comerciante");
  });

  it("lo que pide sesión sin pedir rol", () => {
    expect(zonaDe("/negocios/alta")).toBe("sesion");
    expect(zonaDe("/mis-cupones")).toBe("sesion");
    expect(zonaDe("/mis-cupones/abc")).toBe("sesion");
    expect(zonaDe("/mis-tucus")).toBe("sesion");
  });

  it("lo propio de la cuenta pide sesión, del rol que sea", () => {
    expect(zonaDe("/cuenta")).toBe("sesion");
    expect(zonaDe("/cuenta/clave")).toBe("sesion");
    for (const rol of ROLES) {
      expect(rolPuedeEntrar(rol, zonaDe("/cuenta/clave"))).toBe(true);
    }
    // Un nombre parecido no cae en la zona.
    expect(zonaDe("/cuentas")).toBe("publica");
  });

  it("/negocios a secas es pública", () => {
    // Es la página que le cuenta la plataforma al comerciante que todavía no
    // entró: si pidiera sesión, nadie llegaría a enterarse.
    expect(zonaDe("/negocios")).toBe("publica");
    expect(zonaDe("/")).toBe("publica");
    expect(zonaDe("/beneficios")).toBe("publica");
    expect(zonaDe("/datos")).toBe("publica");
  });

  it("no confunde un nombre parecido con la zona", () => {
    expect(zonaDe("/administracion")).toBe("publica");
    expect(zonaDe("/negocios/panelistas")).toBe("publica");
    expect(zonaDe("/negocios/altas")).toBe("publica");
    expect(zonaDe("/ingresar/otra")).toBe("publica");
  });

  it("la pantalla de ingreso", () => {
    expect(zonaDe("/ingresar")).toBe("acceso");
  });
});

describe("rolPuedeEntrar", () => {
  it("al panel municipal, sólo ADMIN", () => {
    expect(rolPuedeEntrar("ADMIN", "admin")).toBe(true);
    expect(rolPuedeEntrar("COMERCIANTE", "admin")).toBe(false);
    expect(rolPuedeEntrar("VECINO", "admin")).toBe(false);
  });

  it("al panel del comerciante, sólo COMERCIANTE: tampoco ADMIN", () => {
    expect(rolPuedeEntrar("COMERCIANTE", "comerciante")).toBe(true);
    expect(rolPuedeEntrar("ADMIN", "comerciante")).toBe(false);
    expect(rolPuedeEntrar("VECINO", "comerciante")).toBe(false);
  });

  it("a lo que sólo pide sesión, cualquiera", () => {
    for (const rol of ROLES) {
      expect(rolPuedeEntrar(rol, "sesion")).toBe(true);
      expect(rolPuedeEntrar(rol, "publica")).toBe(true);
    }
  });
});

describe("esRutaInternaSegura", () => {
  it("acepta rutas de este sitio, con consulta y ancla", () => {
    expect(esRutaInternaSegura("/")).toBe(true);
    expect(esRutaInternaSegura("/mis-cupones")).toBe(true);
    expect(esRutaInternaSegura("/admin/comercios?estado=PENDIENTE&pagina=2")).toBe(true);
    expect(esRutaInternaSegura("/beneficios#gastronomia")).toBe(true);
    expect(esRutaInternaSegura("/negocios/alta?desde=https://otro.sitio")).toBe(true);
  });

  it("no acepta una URL absoluta", () => {
    expect(esRutaInternaSegura("https://otro.sitio")).toBe(false);
    expect(esRutaInternaSegura("http://otro.sitio/admin")).toBe(false);
    expect(esRutaInternaSegura("HTTPS://otro.sitio")).toBe(false);
  });

  it("no acepta una URL relativa al protocolo", () => {
    // `//otro.sitio` no tiene esquema, pero el navegador la sigue igual.
    expect(esRutaInternaSegura("//otro.sitio")).toBe(false);
    expect(esRutaInternaSegura("//otro.sitio/admin")).toBe(false);
    expect(esRutaInternaSegura("///otro.sitio")).toBe(false);
  });

  it("no acepta barras invertidas, que el navegador lee como barras", () => {
    expect(esRutaInternaSegura("/\\otro.sitio")).toBe(false);
    expect(esRutaInternaSegura("\\\\otro.sitio")).toBe(false);
    expect(esRutaInternaSegura("/admin\\..\\x")).toBe(false);
  });

  it("no acepta caracteres de control", () => {
    // El navegador borra tabulaciones y saltos de línea antes de resolver la
    // URL: `/<tab>/otro.sitio` termina siendo `//otro.sitio`.
    expect(esRutaInternaSegura("/\t/otro.sitio")).toBe(false);
    expect(esRutaInternaSegura("/\n/otro.sitio")).toBe(false);
    expect(esRutaInternaSegura("/\r/otro.sitio")).toBe(false);
    // Y un salto de línea en una cabecera `Location` parte la respuesta.
    expect(esRutaInternaSegura("/admin\r\nSet-Cookie: x=1")).toBe(false);
    expect(esRutaInternaSegura("/admin\u0000")).toBe(false);
  });

  it("no acepta otros esquemas ni rutas relativas", () => {
    expect(esRutaInternaSegura("javascript:alert(1)")).toBe(false);
    expect(esRutaInternaSegura("data:text/html,hola")).toBe(false);
    expect(esRutaInternaSegura("admin")).toBe(false);
    expect(esRutaInternaSegura("./admin")).toBe(false);
    expect(esRutaInternaSegura(" /admin")).toBe(false);
  });

  it("no acepta nada que no sea un texto con contenido", () => {
    expect(esRutaInternaSegura("")).toBe(false);
    expect(esRutaInternaSegura(null)).toBe(false);
    expect(esRutaInternaSegura(undefined)).toBe(false);
    expect(esRutaInternaSegura(42)).toBe(false);
    expect(esRutaInternaSegura(["/admin"])).toBe(false);
    // Lo que da `FormData.get` cuando el campo es un archivo.
    expect(esRutaInternaSegura(new Blob(["/admin"]))).toBe(false);
  });

  it("no acepta una ruta desmedida", () => {
    expect(esRutaInternaSegura(`/${"a".repeat(1023)}`)).toBe(true);
    expect(esRutaInternaSegura(`/${"a".repeat(1024)}`)).toBe(false);
  });
});

describe("destinoTrasIngreso", () => {
  it("respeta un volverA al que ese rol puede entrar", () => {
    expect(destinoTrasIngreso("VECINO", "/mis-cupones")).toBe("/mis-cupones");
    expect(destinoTrasIngreso("VECINO", "/negocios/alta")).toBe("/negocios/alta");
    expect(destinoTrasIngreso("ADMIN", "/admin/comercios?estado=PENDIENTE")).toBe(
      "/admin/comercios?estado=PENDIENTE",
    );
    expect(destinoTrasIngreso("COMERCIANTE", "/negocios/panel/cupones")).toBe(
      "/negocios/panel/cupones",
    );
    // Una página pública también vale: quizás estaba mirando un beneficio.
    expect(destinoTrasIngreso("COMERCIANTE", "/beneficios#hogar")).toBe(
      "/beneficios#hogar",
    );
  });

  it("sin volverA, cada uno a su pantalla", () => {
    for (const vacio of ["", null, undefined]) {
      expect(destinoTrasIngreso("ADMIN", vacio)).toBe("/admin");
      expect(destinoTrasIngreso("COMERCIANTE", vacio)).toBe("/negocios/panel");
      expect(destinoTrasIngreso("VECINO", vacio)).toBe("/beneficios");
    }
  });

  it("un volverA hacia otro sitio se descarta", () => {
    expect(destinoTrasIngreso("ADMIN", "https://otro.sitio")).toBe("/admin");
    expect(destinoTrasIngreso("VECINO", "//otro.sitio")).toBe("/beneficios");
    expect(destinoTrasIngreso("VECINO", "/\\otro.sitio")).toBe("/beneficios");
    expect(destinoTrasIngreso("COMERCIANTE", "/\t/otro.sitio")).toBe(
      "/negocios/panel",
    );
  });

  it("un volverA a una zona ajena se descarta, mirando sólo el camino", () => {
    expect(destinoTrasIngreso("VECINO", "/admin")).toBe("/beneficios");
    expect(destinoTrasIngreso("VECINO", "/admin?x=1")).toBe("/beneficios");
    expect(destinoTrasIngreso("VECINO", "/admin#x")).toBe("/beneficios");
    expect(destinoTrasIngreso("COMERCIANTE", "/admin/comercios")).toBe(
      "/negocios/panel",
    );
    expect(destinoTrasIngreso("ADMIN", "/negocios/panel")).toBe("/admin");
  });

  it("no devuelve a la pantalla de ingreso", () => {
    expect(destinoTrasIngreso("VECINO", "/ingresar")).toBe("/beneficios");
    expect(destinoTrasIngreso("ADMIN", "/ingresar?volverA=/admin")).toBe("/admin");
  });

  it("sin un volverA que sirva, va a donde se le diga y no al rol", () => {
    expect(destinoTrasIngreso("VECINO", "", "/negocios/alta")).toBe(
      "/negocios/alta",
    );
    expect(destinoTrasIngreso("VECINO", "https://otro.sitio", "/negocios/alta")).toBe(
      "/negocios/alta",
    );
    expect(destinoTrasIngreso("VECINO", "/admin", "/negocios/alta")).toBe(
      "/negocios/alta",
    );
    // Con uno que sirve, gana el volverA.
    expect(destinoTrasIngreso("VECINO", "/mis-cupones", "/negocios/alta")).toBe(
      "/mis-cupones",
    );
  });
});

describe("destinoPropio", () => {
  it("la cuenta invitada que todavía no pidió el alta va al alta", () => {
    expect(destinoPropio({ rol: "VECINO", invitada: true })).toBe(
      "/negocios/alta",
    );
  });

  it("con el alta pedida ya es comerciante y va a su panel", () => {
    expect(destinoPropio({ rol: "COMERCIANTE", invitada: true })).toBe(
      "/negocios/panel",
    );
  });

  it("el resto, a la pantalla de su rol", () => {
    for (const rol of ROLES) {
      expect(destinoPropio({ rol, invitada: false })).toBe(destinoSegunRol(rol));
    }
    expect(destinoPropio({ rol: "ADMIN", invitada: true })).toBe("/admin");
  });
});

describe("destinoParaCambiarClave", () => {
  it("sin volverA, al cambio de clave a secas", () => {
    for (const vacio of ["", null, undefined]) {
      expect(destinoParaCambiarClave(vacio)).toBe("/cuenta/clave");
    }
  });

  it("conserva un volverA interno para después del cambio", () => {
    expect(destinoParaCambiarClave("/negocios/alta")).toBe(
      "/cuenta/clave?volverA=%2Fnegocios%2Falta",
    );
    expect(destinoParaCambiarClave("/beneficios?rubro=HOGAR")).toBe(
      "/cuenta/clave?volverA=%2Fbeneficios%3Frubro%3DHOGAR",
    );
  });

  it("no anota un volverA hacia otro sitio", () => {
    expect(destinoParaCambiarClave("https://otro.sitio")).toBe("/cuenta/clave");
    expect(destinoParaCambiarClave("//otro.sitio")).toBe("/cuenta/clave");
    expect(destinoParaCambiarClave("/\\otro.sitio")).toBe("/cuenta/clave");
  });

  it("no se anota a sí mismo", () => {
    expect(destinoParaCambiarClave("/cuenta/clave")).toBe("/cuenta/clave");
    expect(destinoParaCambiarClave("/cuenta/clave?volverA=/x")).toBe(
      "/cuenta/clave",
    );
  });
});
