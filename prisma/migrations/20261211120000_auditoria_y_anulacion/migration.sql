-- CreateEnum
CREATE TYPE "AccionDeAdmin" AS ENUM ('APROBAR_COMERCIO', 'RECHAZAR_COMERCIO', 'REABRIR_COMERCIO', 'SUSPENDER_COMERCIO', 'PAUSAR_CUPON', 'REANUDAR_CUPON');

-- AlterTable
ALTER TABLE "canjes" ADD COLUMN     "anuladoEn" TIMESTAMP(3),
ADD COLUMN     "anuladoPorId" UUID;

-- CreateTable
CREATE TABLE "registros_de_admin" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "accion" "AccionDeAdmin" NOT NULL,
    "comercioId" UUID,
    "cuponId" UUID,
    "motivo" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_de_admin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "registros_de_admin_creadoEn_idx" ON "registros_de_admin"("creadoEn");

-- CreateIndex
CREATE INDEX "registros_de_admin_comercioId_idx" ON "registros_de_admin"("comercioId");

-- AddForeignKey
ALTER TABLE "canjes" ADD CONSTRAINT "canjes_anuladoPorId_fkey" FOREIGN KEY ("anuladoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_de_admin" ADD CONSTRAINT "registros_de_admin_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_de_admin" ADD CONSTRAINT "registros_de_admin_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_de_admin" ADD CONSTRAINT "registros_de_admin_cuponId_fkey" FOREIGN KEY ("cuponId") REFERENCES "cupones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

