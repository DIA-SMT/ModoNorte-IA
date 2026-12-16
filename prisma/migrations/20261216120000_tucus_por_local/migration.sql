-- Tucus por local: cada local tiene sus propios Tucus.
--
-- El cliente escanea el QR fijo de la caja del local (comercios.codigoDeCaja),
-- el vendedor le carga la compra por importe con la regla del local
-- (reglas_de_tucus) o la visita, y los Tucus quedan en el saldo de esa persona
-- en ese local (saldos_de_tucus). Cada renglón de la libreta lleva su local.
--
-- Sólo agrega: columnas que aceptan nulo o tienen valor por defecto, tablas e
-- índices nuevos, y valores de enum. La versión anterior sigue funcionando
-- contra esta base si hubiera que volver atrás. Lo que quedó sin uso
-- (pases_de_visita, usuarios.bienvenidaTucusEn) se borra en otra migración,
-- cuando esta versión ya esté asentada.
--
-- Los valores nuevos de los enum no se usan en esta misma migración (Postgres
-- no lo permite dentro de la transacción que los agrega).

ALTER TYPE "MotivoDeTucus" ADD VALUE 'COMPRA';
ALTER TYPE "MotivoDeTucus" ADD VALUE 'ANULACION_DE_COMPRA';

-- AlterEnum
ALTER TYPE "AccionDeAdmin" ADD VALUE 'REVERTIR_COMPRA';

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "ultimoMovimientoVisto" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "comercios" ADD COLUMN     "codigoDeCaja" TEXT;

-- AlterTable
ALTER TABLE "registros_de_admin" ADD COLUMN     "compraId" UUID;

-- AlterTable
ALTER TABLE "movimientos_de_tucus" ADD COLUMN     "comercioId" UUID,
ADD COLUMN     "compraId" UUID,
ADD COLUMN     "saldoEnLocal" INTEGER;

-- CreateTable
CREATE TABLE "saldos_de_tucus" (
    "usuarioId" UUID NOT NULL,
    "comercioId" UUID NOT NULL,
    "saldo" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saldos_de_tucus_pkey" PRIMARY KEY ("usuarioId","comercioId")
);

-- CreateTable
CREATE TABLE "reglas_de_tucus" (
    "id" UUID NOT NULL,
    "comercioId" UUID NOT NULL,
    "centavosPorTucu" INTEGER NOT NULL,
    "tucusPorVisita" INTEGER NOT NULL,
    "vigenteDesde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadaPorId" UUID,

    CONSTRAINT "reglas_de_tucus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "presencias_en_caja" (
    "usuarioId" UUID NOT NULL,
    "comercioId" UUID NOT NULL,
    "llegadaEn" TIMESTAMP(3) NOT NULL,
    "atendidaEn" TIMESTAMP(3),

    CONSTRAINT "presencias_en_caja_pkey" PRIMARY KEY ("usuarioId","comercioId")
);

-- CreateTable
CREATE TABLE "compras_con_tucus" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "comercioId" UUID NOT NULL,
    "importeCentavos" INTEGER NOT NULL,
    "tucus" INTEGER NOT NULL,
    "reglaId" UUID,
    "centavosPorTucu" INTEGER NOT NULL,
    "numeroDeTicket" TEXT,
    "claveDeIdempotencia" TEXT NOT NULL,
    "confirmadaPorId" UUID,
    "anuladaEn" TIMESTAMP(3),
    "anuladaPorId" UUID,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "compras_con_tucus_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "saldos_de_tucus_comercioId_idx" ON "saldos_de_tucus"("comercioId");

-- CreateIndex
CREATE INDEX "reglas_de_tucus_comercioId_vigenteDesde_idx" ON "reglas_de_tucus"("comercioId", "vigenteDesde");

-- CreateIndex
CREATE INDEX "presencias_en_caja_comercioId_llegadaEn_idx" ON "presencias_en_caja"("comercioId", "llegadaEn");

-- CreateIndex
CREATE UNIQUE INDEX "compras_con_tucus_claveDeIdempotencia_key" ON "compras_con_tucus"("claveDeIdempotencia");

-- CreateIndex
CREATE INDEX "compras_con_tucus_comercioId_creadoEn_idx" ON "compras_con_tucus"("comercioId", "creadoEn");

-- CreateIndex
CREATE INDEX "compras_con_tucus_usuarioId_creadoEn_idx" ON "compras_con_tucus"("usuarioId", "creadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "compras_con_tucus_comercioId_numeroDeTicket_key" ON "compras_con_tucus"("comercioId", "numeroDeTicket");

-- CreateIndex
CREATE UNIQUE INDEX "comercios_codigoDeCaja_key" ON "comercios"("codigoDeCaja");

-- CreateIndex
CREATE INDEX "movimientos_de_tucus_usuarioId_comercioId_idx" ON "movimientos_de_tucus"("usuarioId", "comercioId");

-- CreateIndex
CREATE INDEX "movimientos_de_tucus_comercioId_idx" ON "movimientos_de_tucus"("comercioId");

-- AddForeignKey
ALTER TABLE "registros_de_admin" ADD CONSTRAINT "registros_de_admin_compraId_fkey" FOREIGN KEY ("compraId") REFERENCES "compras_con_tucus"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_de_tucus" ADD CONSTRAINT "movimientos_de_tucus_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_de_tucus" ADD CONSTRAINT "movimientos_de_tucus_compraId_fkey" FOREIGN KEY ("compraId") REFERENCES "compras_con_tucus"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saldos_de_tucus" ADD CONSTRAINT "saldos_de_tucus_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saldos_de_tucus" ADD CONSTRAINT "saldos_de_tucus_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reglas_de_tucus" ADD CONSTRAINT "reglas_de_tucus_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reglas_de_tucus" ADD CONSTRAINT "reglas_de_tucus_creadaPorId_fkey" FOREIGN KEY ("creadaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presencias_en_caja" ADD CONSTRAINT "presencias_en_caja_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "presencias_en_caja" ADD CONSTRAINT "presencias_en_caja_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_con_tucus" ADD CONSTRAINT "compras_con_tucus_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_con_tucus" ADD CONSTRAINT "compras_con_tucus_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_con_tucus" ADD CONSTRAINT "compras_con_tucus_reglaId_fkey" FOREIGN KEY ("reglaId") REFERENCES "reglas_de_tucus"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_con_tucus" ADD CONSTRAINT "compras_con_tucus_confirmadaPorId_fkey" FOREIGN KEY ("confirmadaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compras_con_tucus" ADD CONSTRAINT "compras_con_tucus_anuladaPorId_fkey" FOREIGN KEY ("anuladaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

