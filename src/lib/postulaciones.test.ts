import { describe, expect, it } from "vitest";

import { rolPuedeEntrar, RUTA_POSTULACION, zonaDe } from "@/lib/destinos";
import { mensajeDeAceptacion, mensajeDeRechazo } from "@/lib/postulaciones";

const P = {
  responsable: "Juana",
  nombre: "Fiambrería de Prueba",
  email: "juana@ejemplo.invalid",
};

describe("los mensajes para quien se postuló", () => {
  it("al aceptar dice por dónde entra y no lleva la clave", () => {
    const texto = mensajeDeAceptacion(P, "https://sitio");
    expect(texto).toContain("https://sitio/ingresar");
    expect(texto).toContain(P.email);
    expect(texto).toContain("te la pasamos aparte");
  });

  it("al rechazar dice el motivo y cómo volver a postularse", () => {
    const texto = mensajeDeRechazo(P, "Falta el rubro.", "https://sitio");
    expect(texto).toContain("Falta el rubro.");
    expect(texto).toContain(`https://sitio${RUTA_POSTULACION}`);
  });
});

it("la postulación es pública y su bandeja sólo de la administración", () => {
  expect(zonaDe(RUTA_POSTULACION)).toBe("publica");
  const bandeja = zonaDe("/admin/postulaciones");
  expect(rolPuedeEntrar("ADMIN", bandeja)).toBe(true);
  expect(rolPuedeEntrar("COMERCIANTE", bandeja)).toBe(false);
  expect(rolPuedeEntrar("VECINO", bandeja)).toBe(false);
});
