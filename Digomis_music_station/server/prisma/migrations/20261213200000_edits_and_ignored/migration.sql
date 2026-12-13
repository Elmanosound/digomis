-- AlterTable
ALTER TABLE "Track" ADD COLUMN     "edits" JSONB;

-- CreateTable
CREATE TABLE "IgnoredFile" (
    "id" TEXT NOT NULL,
    "libraryId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileSize" BIGINT NOT NULL,
    "edits" JSONB,
    "ignoredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IgnoredFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArtistRename" (
    "from" TEXT NOT NULL,
    "to" TEXT NOT NULL,

    CONSTRAINT "ArtistRename_pkey" PRIMARY KEY ("from")
);

-- CreateTable
CREATE TABLE "AlbumRename" (
    "fromArtist" TEXT NOT NULL,
    "fromTitle" TEXT NOT NULL,
    "toArtist" TEXT NOT NULL,
    "toTitle" TEXT NOT NULL,

    CONSTRAINT "AlbumRename_pkey" PRIMARY KEY ("fromArtist","fromTitle")
);

-- CreateIndex
CREATE UNIQUE INDEX "IgnoredFile_filePath_key" ON "IgnoredFile"("filePath");

-- CreateIndex
CREATE INDEX "IgnoredFile_libraryId_idx" ON "IgnoredFile"("libraryId");

-- AddForeignKey
ALTER TABLE "IgnoredFile" ADD CONSTRAINT "IgnoredFile_libraryId_fkey" FOREIGN KEY ("libraryId") REFERENCES "Library"("id") ON DELETE CASCADE ON UPDATE CASCADE;
