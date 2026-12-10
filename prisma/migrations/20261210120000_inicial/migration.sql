-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('VECINO', 'COMERCIANTE', 'ADMIN');

-- CreateEnum
CREATE TYPE "EstadoComercio" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "Rubro" AS ENUM ('GASTRONOMIA', 'ALMACEN_Y_FIAMBRERIA', 'INDUMENTARIA', 'HOGAR', 'SERVICIOS', 'OTROS');

-- CreateEnum
CREATE TYPE "Planta" AS ENUM ('BAJA', 'ALTA');

-- CreateEnum
CREATE TYPE "EstadoCupon" AS ENUM ('BORRADOR', 'PUBLICADO', 'PAUSADO', 'FINALIZADO');

-- CreateEnum
CREATE TYPE "EstadoCanje" AS ENUM ('EMITIDO', 'CANJEADO', 'VENCIDO', 'ANULADO');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" "Rol" NOT NULL DEFAULT 'VECINO',
    "passwordHash" TEXT,
    "sesionesValidasDesde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "documento" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comercios" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "rubro" "Rubro" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "planta" "Planta" NOT NULL,
    "numeroLocal" TEXT NOT NULL,
    "horarios" TEXT,
    "whatsapp" TEXT,
    "telefono" TEXT,
    "email" TEXT,
    "instagram" TEXT,
    "sitioWeb" TEXT,
    "logo" TEXT,
    "imagenPortada" TEXT,
    "responsable" TEXT NOT NULL,
    "cuit" TEXT,
    "estado" "EstadoComercio" NOT NULL DEFAULT 'PENDIENTE',
    "motivoRechazo" TEXT,
    "revisadoEn" TIMESTAMP(3),
    "revisadoPorId" UUID,
    "esEjemplo" BOOLEAN NOT NULL DEFAULT false,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comercios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cupones" (
    "id" UUID NOT NULL,
    "comercioId" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    "sello" TEXT NOT NULL,
    "condiciones" TEXT,
    "vigenteDesde" TIMESTAMP(3) NOT NULL,
    "vigenteHasta" TIMESTAMP(3) NOT NULL,
    "diasYHorarios" TEXT,
    "cupoTotal" INTEGER,
    "limitePorUsuario" INTEGER NOT NULL DEFAULT 1,
    "estado" "EstadoCupon" NOT NULL DEFAULT 'BORRADOR',
    "pausadoPorAdmin" BOOLEAN NOT NULL DEFAULT false,
    "motivoPausa" TEXT,
    "canjesRealizados" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cupones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canjes" (
    "id" UUID NOT NULL,
    "cuponId" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "codigoCorto" TEXT NOT NULL,
    "estado" "EstadoCanje" NOT NULL DEFAULT 'EMITIDO',
    "emitidoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "canjeadoEn" TIMESTAMP(3),
    "canjeadoPorId" UUID,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "canjes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE INDEX "usuarios_documento_idx" ON "usuarios"("documento");

-- CreateIndex
CREATE UNIQUE INDEX "comercios_usuarioId_key" ON "comercios"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "comercios_slug_key" ON "comercios"("slug");

-- CreateIndex
CREATE INDEX "comercios_estado_idx" ON "comercios"("estado");

-- CreateIndex
CREATE INDEX "comercios_rubro_idx" ON "comercios"("rubro");

-- CreateIndex
CREATE INDEX "cupones_estado_vigenteHasta_idx" ON "cupones"("estado", "vigenteHasta");

-- CreateIndex
CREATE INDEX "cupones_comercioId_idx" ON "cupones"("comercioId");

-- CreateIndex
CREATE UNIQUE INDEX "canjes_codigo_key" ON "canjes"("codigo");

-- CreateIndex
CREATE INDEX "canjes_usuarioId_cuponId_idx" ON "canjes"("usuarioId", "cuponId");

-- CreateIndex
CREATE INDEX "canjes_cuponId_estado_idx" ON "canjes"("cuponId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "canjes_cuponId_codigoCorto_key" ON "canjes"("cuponId", "codigoCorto");

-- AddForeignKey
ALTER TABLE "comercios" ADD CONSTRAINT "comercios_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comercios" ADD CONSTRAINT "comercios_revisadoPorId_fkey" FOREIGN KEY ("revisadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cupones" ADD CONSTRAINT "cupones_comercioId_fkey" FOREIGN KEY ("comercioId") REFERENCES "comercios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canjes" ADD CONSTRAINT "canjes_cuponId_fkey" FOREIGN KEY ("cuponId") REFERENCES "cupones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canjes" ADD CONSTRAINT "canjes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "canjes" ADD CONSTRAINT "canjes_canjeadoPorId_fkey" FOREIGN KEY ("canjeadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

