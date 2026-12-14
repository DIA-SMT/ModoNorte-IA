-- Tucus, etapa 1: la billetera, la bienvenida y las visitas.
--
-- Aditiva a propósito, como las anteriores: el despliegue aplica las
-- migraciones antes de cambiar de versión, y la versión anterior tiene que
-- seguir andando con la base ya migrada. Sólo se crean un enum, tres tablas y
-- dos columnas con valor por defecto o nulas; nada se renombra ni se borra.

-- CreateEnum
CREATE TYPE "MotivoDeTucus" AS ENUM ('BIENVENIDA', 'VISITA', 'ANULACION_DE_VISITA');

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "bienvenidaTucusEn" TIMESTAMP(3),
ADD COLUMN     "saldoTucus" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "movimientos_de_tucus" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "motivo" "MotivoDeTucus" NOT NULL,
    "visitaId" UUID,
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
CREATE INDEX "movimientos_de_tucus_usuarioId_creadoEn_idx" ON "movimientos_de_tucus"("usuarioId", "creadoEn");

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

