-- Cupones con precio en Tucus. Todo es agregado: columnas que aceptan nulo
-- (nulo = cupón de regalo, como todos los que ya existen) y dos valores nuevos
-- del enum. No cambia ni borra nada de lo que hay.

-- AlterEnum
ALTER TYPE "MotivoDeTucus" ADD VALUE 'CANJE_DE_CUPON';
ALTER TYPE "MotivoDeTucus" ADD VALUE 'ANULACION_DE_CANJE';

-- AlterTable
ALTER TABLE "canjes" ADD COLUMN     "tucusPorCanje" INTEGER;

-- AlterTable
ALTER TABLE "cupones" ADD COLUMN     "tucusPorCanje" INTEGER;

-- AlterTable
ALTER TABLE "movimientos_de_tucus" ADD COLUMN     "canjeId" UUID;

-- CreateIndex
CREATE INDEX "movimientos_de_tucus_canjeId_idx" ON "movimientos_de_tucus"("canjeId");

-- AddForeignKey
ALTER TABLE "movimientos_de_tucus" ADD CONSTRAINT "movimientos_de_tucus_canjeId_fkey" FOREIGN KEY ("canjeId") REFERENCES "canjes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Un precio es un número de Tucus positivo, o no hay precio.
ALTER TABLE "cupones" ADD CONSTRAINT "cupones_tucusPorCanje_positivo" CHECK ("tucusPorCanje" IS NULL OR "tucusPorCanje" > 0);
ALTER TABLE "canjes" ADD CONSTRAINT "canjes_tucusPorCanje_positivo" CHECK ("tucusPorCanje" IS NULL OR "tucusPorCanje" > 0);
