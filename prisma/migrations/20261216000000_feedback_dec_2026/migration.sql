-- CreateEnum
CREATE TYPE "AccountEventType" AS ENUM ('STATUS_CHANGED', 'FLAGS_CLEARED', 'ACCOUNT_DELETED', 'WALLET_FORFEITED', 'RESET_LINK_CREATED', 'BANK_DETAILS_UNLOCKED', 'NOTE');

-- CreateEnum
CREATE TYPE "BankDetailsStatus" AS ENUM ('IN_REVIEW', 'APPROVED', 'UNLOCKED');

-- AlterEnum
ALTER TYPE "AccountStatus" ADD VALUE 'RESTRICTED_2';

-- AlterEnum
ALTER TYPE "BookStatus" ADD VALUE 'DELETED';

-- AlterEnum
ALTER TYPE "HomepageList" ADD VALUE 'SPLASH';

-- AlterEnum
ALTER TYPE "LedgerType" ADD VALUE 'FORFEIT';

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'MODERATOR';

-- AlterTable
ALTER TABLE "Book" ADD COLUMN     "authorMediaDiscountPercent" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedReason" TEXT,
ADD COLUMN     "estimatedWords" INTEGER;

-- AlterTable
ALTER TABLE "MediaItem" ADD COLUMN     "priceCents" INTEGER;

-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "mediaItemId" TEXT;

-- AlterTable
ALTER TABLE "RoyaltyLine" ADD COLUMN     "costPercent" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "restrictedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AccountEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actorId" TEXT,
    "type" "AccountEventType" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthorDetails" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "legalName" TEXT NOT NULL,
    "dateOfBirth" TIMESTAMP(3) NOT NULL,
    "nationality" TEXT NOT NULL,
    "idType" TEXT NOT NULL,
    "idNumber" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthorDetails_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Genre" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Genre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankDetails" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "accountNameEnglish" TEXT NOT NULL,
    "bankAddress" TEXT NOT NULL,
    "swiftCode" TEXT NOT NULL,
    "status" "BankDetailsStatus" NOT NULL DEFAULT 'IN_REVIEW',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BankDetails_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureEvent" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "minAccountAgeDays" INTEGER NOT NULL DEFAULT 0,
    "minPurchases" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeatureEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureEventEntry" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "proposedById" TEXT NOT NULL,
    "status" "SlotStatus" NOT NULL DEFAULT 'PROPOSED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeatureEventEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccountEvent_userId_createdAt_idx" ON "AccountEvent"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AuthorDetails_userId_key" ON "AuthorDetails"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Genre_name_key" ON "Genre"("name");

-- CreateIndex
CREATE UNIQUE INDEX "BankDetails_authorId_key" ON "BankDetails"("authorId");

-- CreateIndex
CREATE UNIQUE INDEX "FeatureEventEntry_eventId_bookId_key" ON "FeatureEventEntry"("eventId", "bookId");

-- AddForeignKey
ALTER TABLE "AccountEvent" ADD CONSTRAINT "AccountEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountEvent" ADD CONSTRAINT "AccountEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuthorDetails" ADD CONSTRAINT "AuthorDetails_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankDetails" ADD CONSTRAINT "BankDetails_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "AuthorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_mediaItemId_fkey" FOREIGN KEY ("mediaItemId") REFERENCES "MediaItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeatureEventEntry" ADD CONSTRAINT "FeatureEventEntry_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "FeatureEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeatureEventEntry" ADD CONSTRAINT "FeatureEventEntry_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Genres become admin-managed: start with the existing list plus any genre already used by a book.
INSERT INTO "Genre" ("id", "name", "position") VALUES
  ('genre_fantasy', 'Fantasy', 1), ('genre_romance', 'Romance', 2), ('genre_thriller', 'Thriller', 3),
  ('genre_mystery', 'Mystery', 4), ('genre_drama', 'Drama', 5), ('genre_poetry', 'Poetry', 6),
  ('genre_action', 'Action', 7), ('genre_scifi', 'Sci-Fi', 8), ('genre_horror', 'Horror', 9)
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "Genre" ("id", "name", "position")
SELECT 'genre_' || md5(g), g, 100 FROM (SELECT DISTINCT unnest("genres") AS g FROM "Book") used
ON CONFLICT ("name") DO NOTHING;
