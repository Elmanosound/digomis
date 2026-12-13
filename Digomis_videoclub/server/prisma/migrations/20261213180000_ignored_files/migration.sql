-- CreateTable
CREATE TABLE "IgnoredFile" (
    "id" TEXT NOT NULL,
    "libraryId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileSize" BIGINT NOT NULL,
    "ignoredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IgnoredFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IgnoredFile_filePath_key" ON "IgnoredFile"("filePath");

-- CreateIndex
CREATE INDEX "IgnoredFile_libraryId_idx" ON "IgnoredFile"("libraryId");

-- AddForeignKey
ALTER TABLE "IgnoredFile" ADD CONSTRAINT "IgnoredFile_libraryId_fkey" FOREIGN KEY ("libraryId") REFERENCES "Library"("id") ON DELETE CASCADE ON UPDATE CASCADE;
