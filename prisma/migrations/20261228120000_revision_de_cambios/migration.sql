-- Revisión de los cambios de ficha de un local ya aprobado. Todo es agregado:
-- una tabla nueva, tres tipos nuevos, tres valores más en la auditoría y una
-- columna que acepta nulo. No cambia ni borra nada de lo que hay.

-- CreateEnum
CREATE TYPE "SeccionDeFicha" AS ENUM ('IDENTIDAD', 'CONTACTO', 'TEXTOS', 'LOGO', 'PORTADA');

-- CreateEnum
CREATE TYPE "EstadoDeCambio" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO', 'BAJADO');

-- CreateEnum
CREATE TYPE "VeredictoDeMigue" AS ENUM ('BIEN', 'MIRAR');

-- AlterEnum

ALTER TYPE "AccionDeAdmin" ADD VALUE 'APROBAR_CAMBIO';
ALTER TYPE "AccionDeAdmin" ADD VALUE 'RECHAZAR_CAMBIO';
ALTER TYPE "AccionDeAdmin" ADD VALUE 'BAJAR_CAMBIO';

-- AlterTable
ALTER TABLE "comercios" ADD COLUMN     "revisionPorPersonaHasta" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "cambios_de_ficha" (
    "id" UUID NOT NULL,
    "comercioId" UUID NOT NULL,
    "seccion" "SeccionDeFicha" NOT NULL,
    "datos" JSONB NOT NULL,
    "anterior" JSONB,
    "estado" "EstadoDeCambio" NOT NULL DEFAULT 'PENDIENTE',
    "motivo" TEXT,
    "porMigue" BOOLEAN NOT NULL DEFAULT false,
    "veredictoMigue" "VeredictoDeMigue",
    "motivoMigue" TEXT,
    "enviadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revisadoEn" TIMESTAMP(3),
    "revisadoPorId" UUID,

    CONSTRAINT "cambios_de_ficha_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cambios_de_ficha_estado_enviadoEn_idx" ON "cambios_de_ficha"("estado", "enviadoEn");

-- CreateIndex
CREATE INDEX "cambios_de_ficha_comercioId_seccion_enviadoEn_idx" ON "cambios_de_ficha"("comercioId", "seccion", "enviadoEn");

-- AddForeignKey
ALTER TABLE "cambios_de_ficha" ADD CONSTRAINT "cambios_de_ficha_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cambios_de_ficha" ADD CONSTRAINT "cambios_de_ficha_revisadoPorId_fkey" FOREIGN KEY ("revisadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- A lo sumo un cambio pendiente por local y por sección: dos envíos a la vez
-- no dejan dos versiones esperando.
CREATE UNIQUE INDEX "cambios_de_ficha_un_pendiente" ON "cambios_de_ficha"("comercioId", "seccion") WHERE "estado" = 'PENDIENTE';

-- No se rechaza ni se baja nada sin decir por qué: el comerciante lo lee.
ALTER TABLE "cambios_de_ficha" ADD CONSTRAINT "cambios_de_ficha_motivo" CHECK ("estado" NOT IN ('RECHAZADO', 'BAJADO') OR length(btrim(coalesce("motivo", ''))) > 0);
