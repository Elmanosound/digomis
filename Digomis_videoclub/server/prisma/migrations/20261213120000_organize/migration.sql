-- AlterTable : bibliothèque d'origine de chaque épisode (celle de sa série jusqu'ici)
ALTER TABLE "Episode" ADD COLUMN "libraryId" TEXT;
UPDATE "Episode" SET "libraryId" = "Series"."libraryId" FROM "Series" WHERE "Series"."id" = "Episode"."seriesId";
ALTER TABLE "Episode" ALTER COLUMN "libraryId" SET NOT NULL;

-- CreateTable
CREATE TABLE "UnsortedFile" (
    "id" TEXT NOT NULL,
    "libraryId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileSize" BIGINT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UnsortedFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sortTitle" TEXT NOT NULL,
    "overview" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionMovie" (
    "collectionId" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "CollectionMovie_pkey" PRIMARY KEY ("collectionId","movieId")
);

-- CreateIndex
CREATE UNIQUE INDEX "UnsortedFile_filePath_key" ON "UnsortedFile"("filePath");

-- CreateIndex
CREATE INDEX "UnsortedFile_libraryId_idx" ON "UnsortedFile"("libraryId");

-- CreateIndex
CREATE INDEX "CollectionMovie_movieId_idx" ON "CollectionMovie"("movieId");

-- CreateIndex
CREATE INDEX "Episode_libraryId_idx" ON "Episode"("libraryId");

-- AddForeignKey
ALTER TABLE "Episode" ADD CONSTRAINT "Episode_libraryId_fkey" FOREIGN KEY ("libraryId") REFERENCES "Library"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnsortedFile" ADD CONSTRAINT "UnsortedFile_libraryId_fkey" FOREIGN KEY ("libraryId") REFERENCES "Library"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionMovie" ADD CONSTRAINT "CollectionMovie_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionMovie" ADD CONSTRAINT "CollectionMovie_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;
