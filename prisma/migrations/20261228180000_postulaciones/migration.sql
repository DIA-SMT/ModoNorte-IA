-- Postulaciones de locales. Todo es agregado: una tabla y un tipo nuevos, dos
-- valores más en la auditoría y una columna que acepta nulo.

-- CreateEnum
CREATE TYPE "EstadoDePostulacion" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccionDeAdmin" ADD VALUE 'ACEPTAR_POSTULACION';
ALTER TYPE "AccionDeAdmin" ADD VALUE 'RECHAZAR_POSTULACION';

-- AlterTable
ALTER TABLE "registros_de_admin" ADD COLUMN     "postulacionId" UUID;

-- CreateTable
CREATE TABLE "postulaciones" (
    "id" UUID NOT NULL,
    "responsable" TEXT NOT NULL,
    "documento" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rubro" "Rubro" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "instagram" TEXT,
    "planta" "Planta",
    "numeroLocal" TEXT,
    "estado" "EstadoDePostulacion" NOT NULL DEFAULT 'PENDIENTE',
    "motivo" TEXT,
    "revisadoEn" TIMESTAMP(3),
    "revisadoPorId" UUID,
    "comercioId" UUID,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "postulaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "postulaciones_comercioId_key" ON "postulaciones"("comercioId");

-- CreateIndex
CREATE INDEX "postulaciones_estado_creadoEn_idx" ON "postulaciones"("estado", "creadoEn");

-- CreateIndex
CREATE INDEX "postulaciones_email_idx" ON "postulaciones"("email");

-- AddForeignKey
ALTER TABLE "registros_de_admin" ADD CONSTRAINT "registros_de_admin_postulacionId_fkey" FOREIGN KEY ("postulacionId") REFERENCES "postulaciones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "postulaciones" ADD CONSTRAINT "postulaciones_revisadoPorId_fkey" FOREIGN KEY ("revisadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "postulaciones" ADD CONSTRAINT "postulaciones_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- No se rechaza ninguna sin decir por qué: es lo que se le escribe a la persona.
ALTER TABLE "postulaciones" ADD CONSTRAINT "postulaciones_motivo" CHECK ("estado" <> 'RECHAZADA' OR length(btrim(coalesce("motivo", ''))) > 0);
