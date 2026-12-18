-- Migue, el asistente con IA del sitio y de las apps (estándar DIA, 05-migue).
-- Todo es agregado: dos tablas nuevas, sus reglas y una función de limpieza.
-- No cambia ni borra nada de lo que hay, y no le abre a Migue ninguna otra
-- tabla. Las tablas e índices son los de prisma/schema.prisma; lo demás lo
-- escribí a mano, porque Prisma no lo modela:
--
--   · consultas_migue: cada consulta, recortada a 500 caracteres. En lo público
--     no se guarda quién preguntó (CHECK). Solo inserción: nada de UPDATE ni
--     TRUNCATE, y una consulta de menos de 90 días no se borra.
--   · consumo_migue: el contador por persona y por hora de los topes. La clave
--     es un HMAC (CHECK de la forma), nunca una IP ni un id. El contador solo
--     sube y una hora se borra recién al día siguiente.
--   · f_purgar_migue(): la retención, en la base. La llama la app una vez por
--     día (src/lib/migue/servidor.ts).

-- CreateTable
CREATE TABLE "consultas_migue" (
    "id" BIGSERIAL NOT NULL,
    "en" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canal" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "herramientas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "duracionMs" INTEGER NOT NULL,
    "tokensEntrada" INTEGER,
    "tokensSalida" INTEGER,
    "modelo" TEXT,
    "pantalla" TEXT,
    "pregunta" TEXT NOT NULL,
    "respuesta" TEXT NOT NULL,
    "usuarioId" UUID,

    CONSTRAINT "consultas_migue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consumo_migue" (
    "clave" TEXT NOT NULL,
    "ventana" TIMESTAMPTZ(6) NOT NULL,
    "consultas" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "consumo_migue_pkey" PRIMARY KEY ("clave","ventana")
);

-- CreateIndex
CREATE INDEX "consultas_migue_en_idx" ON "consultas_migue"("en");

-- CreateIndex
CREATE INDEX "consultas_migue_canal_resultado_en_idx" ON "consultas_migue"("canal", "resultado", "en");

-- CreateIndex
CREATE INDEX "consumo_migue_ventana_idx" ON "consumo_migue"("ventana");

-- ===========================================================================
-- Reglas de consultas_migue
-- ===========================================================================

ALTER TABLE "consultas_migue"
  ADD CONSTRAINT "consultas_migue_canal_check" CHECK ("canal" IN ('publico', 'interno')),
  ADD CONSTRAINT "consultas_migue_resultado_check"
    CHECK ("resultado" IN ('respondida', 'sin_respuesta', 'fallback', 'tope', 'rechazada', 'error')),
  -- Lo público no guarda quién preguntó; lo interno, siempre.
  ADD CONSTRAINT "consultas_migue_usuario_check" CHECK (("canal" = 'publico') = ("usuarioId" IS NULL)),
  ADD CONSTRAINT "consultas_migue_pantalla_check"
    CHECK ("pantalla" IS NULL OR ("canal" = 'interno' AND "pantalla" ~ '^[a-z][a-z0-9-]{0,39}$')),
  -- Hoy Migue no tiene herramientas: la lista va vacía.
  ADD CONSTRAINT "consultas_migue_herramientas_check"
    CHECK ("herramientas" IS NOT NULL AND cardinality("herramientas") = 0),
  ADD CONSTRAINT "consultas_migue_textos_check"
    CHECK (char_length("pregunta") <= 500 AND char_length("respuesta") <= 500),
  ADD CONSTRAINT "consultas_migue_numeros_check" CHECK (
    "duracionMs" >= 0 AND ("tokensEntrada" IS NULL OR "tokensEntrada" >= 0) AND ("tokensSalida" IS NULL OR "tokensSalida" >= 0)),
  ADD CONSTRAINT "consultas_migue_modelo_check" CHECK ("modelo" IS NULL OR char_length("modelo") BETWEEN 1 AND 100);

CREATE FUNCTION consultas_migue_proteger() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."en" >= now() - interval '90 days' THEN
      RAISE EXCEPTION 'consultas_migue: solo se borran las consultas de más de 90 días (f_purgar_migue)';
    END IF;
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'consultas_migue es solo inserción: % rechazado', TG_OP;
END
$$;

CREATE TRIGGER consultas_migue_proteger
  BEFORE UPDATE OR DELETE ON "consultas_migue"
  FOR EACH ROW EXECUTE FUNCTION consultas_migue_proteger();
CREATE TRIGGER consultas_migue_proteger_truncate
  BEFORE TRUNCATE ON "consultas_migue"
  FOR EACH STATEMENT EXECUTE FUNCTION consultas_migue_proteger();

-- ===========================================================================
-- Reglas de consumo_migue
-- ===========================================================================

ALTER TABLE "consumo_migue"
  -- El HMAC en base64url, recortado a 32 caracteres (src/lib/migue/tope.ts).
  ADD CONSTRAINT "consumo_migue_clave_check" CHECK ("clave" ~ '^[A-Za-z0-9_-]{32}$'),
  ADD CONSTRAINT "consumo_migue_consultas_check" CHECK ("consultas" >= 0);

CREATE FUNCTION consumo_migue_proteger() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."ventana" >= now() - interval '1 day' THEN
      RAISE EXCEPTION 'consumo_migue: una hora se borra recién al día siguiente (f_purgar_migue)';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW."clave" <> OLD."clave" OR NEW."ventana" <> OLD."ventana" OR NEW."consultas" < OLD."consultas" THEN
    RAISE EXCEPTION 'consumo_migue: el contador solo sube';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER consumo_migue_proteger
  BEFORE UPDATE OR DELETE ON "consumo_migue"
  FOR EACH ROW EXECUTE FUNCTION consumo_migue_proteger();

-- ===========================================================================
-- La retención
-- ===========================================================================

CREATE FUNCTION f_purgar_migue() RETURNS void
  LANGUAGE sql
  AS $$
  DELETE FROM "consultas_migue" WHERE "en" < now() - interval '90 days';
  DELETE FROM "consumo_migue" WHERE "ventana" < now() - interval '1 day';
$$;
