-- Cuentas de comerciante por invitación.
--
-- Aditiva a propósito: el despliegue aplica las migraciones antes de cambiar
-- de versión, y la versión anterior tiene que seguir andando con la base ya
-- migrada. Sólo se agregan valores a un enum y columnas nulas o con valor por
-- defecto; nada se renombra ni se borra.
--
-- PostgreSQL deja agregar valores a un enum dentro de una transacción (desde
-- la 12), pero no USARLOS en esa misma transacción: ningún paso de acá abajo
-- escribe ni compara con 'CREAR_CUENTA' o 'RESTABLECER_CLAVE'.

-- AlterEnum
ALTER TYPE "AccionDeAdmin" ADD VALUE 'CREAR_CUENTA';
ALTER TYPE "AccionDeAdmin" ADD VALUE 'RESTABLECER_CLAVE';

-- AlterTable
ALTER TABLE "registros_de_admin" ADD COLUMN     "usuarioId" UUID;

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "claveTemporal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "creadoPorId" UUID;

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_de_admin" ADD CONSTRAINT "registros_de_admin_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
