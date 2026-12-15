-- Tucus, etapa 1: la billetera, la bienvenida, las visitas y su auditoría.
--
-- Aditiva a propósito, como las anteriores: el despliegue aplica las
-- migraciones antes de cambiar de versión, y la versión anterior tiene que
-- seguir andando con la base ya migrada. Sólo se crean un enum y tres tablas,
-- se agregan valores a un enum y columnas nulas o con valor por defecto; nada
-- se renombra ni se borra.
--
-- PostgreSQL deja agregar valores a un enum dentro de una transacción, pero
-- no usarlos en esa misma transacción: nada de acá abajo escribe ni compara
-- con los valores nuevos de "AccionDeAdmin".

-- CreateEnum
CREATE TYPE "MotivoDeTucus" AS ENUM ('BIENVENIDA', 'VISITA', 'ANULACION_DE_VISITA', 'REVERSION_MUNICIPAL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccionDeAdmin" ADD VALUE 'CONGELAR_TUCUS';
ALTER TYPE "AccionDeAdmin" ADD VALUE 'DESCONGELAR_TUCUS';
ALTER TYPE "AccionDeAdmin" ADD VALUE 'REVERTIR_VISITA';
ALTER TYPE "AccionDeAdmin" ADD VALUE 'BLOQUEAR_VISITAS';
ALTER TYPE "AccionDeAdmin" ADD VALUE 'DESBLOQUEAR_VISITAS';

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "bienvenidaTucusEn" TIMESTAMP(3),
ADD COLUMN     "saldoTucus" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "tucusCongeladosEn" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "comercios" ADD COLUMN     "visitasBloqueadas" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "registros_de_admin" ADD COLUMN     "visitaId" UUID;

-- CreateTable
CREATE TABLE "movimientos_de_tucus" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "huella" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" "MotivoDeTucus" NOT NULL,
    "visitaId" UUID,
    "disponibleDesde" TIMESTAMP(3) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_de_tucus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visitas" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "comercioId" UUID NOT NULL,
    "dia" DATE NOT NULL,
    "tucus" INTEGER NOT NULL,
    "confirmadaPorId" UUID,
    "anuladaEn" TIMESTAMP(3),
    "anuladaPorId" UUID,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visitas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pases_de_visita" (
    "usuarioId" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "codigoCorto" TEXT NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pases_de_visita_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_de_tucus_usuarioId_numero_key" ON "movimientos_de_tucus"("usuarioId", "numero");

-- CreateIndex
CREATE INDEX "visitas_usuarioId_dia_idx" ON "visitas"("usuarioId", "dia");

-- CreateIndex
CREATE INDEX "visitas_comercioId_creadoEn_idx" ON "visitas"("comercioId", "creadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "visitas_usuarioId_comercioId_dia_key" ON "visitas"("usuarioId", "comercioId", "dia");

-- CreateIndex
CREATE UNIQUE INDEX "pases_de_visita_codigo_key" ON "pases_de_visita"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "pases_de_visita_codigoCorto_key" ON "pases_de_visita"("codigoCorto");

-- AddForeignKey
ALTER TABLE "registros_de_admin" ADD CONSTRAINT "registros_de_admin_visitaId_fkey" FOREIGN KEY ("visitaId") REFERENCES "visitas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_de_tucus" ADD CONSTRAINT "movimientos_de_tucus_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_de_tucus" ADD CONSTRAINT "movimientos_de_tucus_visitaId_fkey" FOREIGN KEY ("visitaId") REFERENCES "visitas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_confirmadaPorId_fkey" FOREIGN KEY ("confirmadaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitas" ADD CONSTRAINT "visitas_anuladaPorId_fkey" FOREIGN KEY ("anuladaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pases_de_visita" ADD CONSTRAINT "pases_de_visita_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

