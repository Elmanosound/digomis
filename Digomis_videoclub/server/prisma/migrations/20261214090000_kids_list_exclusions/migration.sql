-- AlterTable
ALTER TABLE "Movie" ADD COLUMN     "kidsAllowed" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Series" ADD COLUMN     "kidsAllowed" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ExcludedFolder" (
    "id" TEXT NOT NULL,
    "libraryId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExcludedFolder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KeptDuplicate" (
    "key" TEXT NOT NULL,

    CONSTRAINT "KeptDuplicate_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ListEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "movieId" TEXT,
    "seriesId" TEXT,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExcludedFolder_libraryId_path_key" ON "ExcludedFolder"("libraryId", "path");

-- CreateIndex
CREATE INDEX "ListEntry_userId_addedAt_idx" ON "ListEntry"("userId", "addedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ListEntry_userId_movieId_key" ON "ListEntry"("userId", "movieId");

-- CreateIndex
CREATE UNIQUE INDEX "ListEntry_userId_seriesId_key" ON "ListEntry"("userId", "seriesId");

-- AddForeignKey
ALTER TABLE "ExcludedFolder" ADD CONSTRAINT "ExcludedFolder_libraryId_fkey" FOREIGN KEY ("libraryId") REFERENCES "Library"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListEntry" ADD CONSTRAINT "ListEntry_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListEntry" ADD CONSTRAINT "ListEntry_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE CASCADE ON UPDATE CASCADE;
