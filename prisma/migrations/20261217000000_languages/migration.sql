-- CreateTable
CREATE TABLE "Language" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Language_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Language_code_key" ON "Language"("code");


-- Starting languages, plus any language already used by a book.
INSERT INTO "Language" ("id", "code", "name", "position") VALUES
  ('lang_en', 'en', 'English', 1),
  ('lang_sn', 'sn', 'Shona', 2),
  ('lang_nd', 'nd', 'Ndebele', 3)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "Language" ("id", "code", "name", "position")
SELECT 'lang_' || b."language", b."language", b."language", 100
FROM (SELECT DISTINCT "language" FROM "Book") b
ON CONFLICT ("code") DO NOTHING;
