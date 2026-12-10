import { describe, expect, it } from "vitest";

import {
  enlaceInstagram,
  enlaceSitioWeb,
  enlaceTelefono,
} from "@/lib/contacto";

/**
 * De acá salen `href` que se publican en un sitio municipal. Lo que se prueba
 * es que un dato mal cargado no se convierta en un enlace a cualquier lado.
 */

describe("enlaceSitioWeb", () => {
  it("acepta http y https", () => {
    expect(enlaceSitioWeb("https://www.ejemplo.com.ar")).toEqual({
      href: "https://www.ejemplo.com.ar/",
      texto: "ejemplo.com.ar",
    });
    expect(enlaceSitioWeb(" http://ejemplo.com/carta ")).toEqual({
      href: "http://ejemplo.com/carta",
      texto: "ejemplo.com/carta",
    });
  });

  it("rechaza cualquier otro esquema", () => {
    for (const malo of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "mailto:alguien@ejemplo.com",
    ]) {
      expect(enlaceSitioWeb(malo), malo).toBeNull();
    }
  });

  it("rechaza lo que no es una dirección completa", () => {
    for (const malo of [null, undefined, "", "   ", "ejemplo.com", "//ejemplo.com", "/admin"]) {
      expect(enlaceSitioWeb(malo), String(malo)).toBeNull();
    }
  });

  it("rechaza una dirección con usuario, que disfraza a dónde va", () => {
    expect(enlaceSitioWeb("https://smt.gob.ar@otro.sitio/")).toBeNull();
  });
});

describe("enlaceInstagram", () => {
  it("arma el perfil a partir del usuario", () => {
    expect(enlaceInstagram("mercado.norte_smt")).toEqual({
      href: "https://www.instagram.com/mercado.norte_smt/",
      texto: "@mercado.norte_smt",
    });
    expect(enlaceInstagram("@local12")?.texto).toBe("@local12");
  });

  it("rechaza lo que no es un usuario", () => {
    for (const malo of [null, "", "con espacio", "a/b", "../../x", "a?b=1", "x".repeat(31)]) {
      expect(enlaceInstagram(malo), String(malo)).toBeNull();
    }
  });
});

describe("enlaceTelefono", () => {
  it("deja sólo los dígitos en el enlace y muestra lo que escribieron", () => {
    expect(enlaceTelefono("(0381) 421-0000")).toEqual({
      href: "tel:03814210000",
      texto: "(0381) 421-0000",
    });
    expect(enlaceTelefono("+54 381 421 0000")?.href).toBe("tel:+543814210000");
  });

  it("no arma un enlace con algo que no es un teléfono", () => {
    for (const malo of [null, "", "123", "llamar a la tarde", "1".repeat(16)]) {
      expect(enlaceTelefono(malo), String(malo)).toBeNull();
    }
  });
});
