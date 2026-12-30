-- CreateTable
CREATE TABLE "CommentImage" (
    "id" SERIAL NOT NULL,
    "commentId" INTEGER NOT NULL,
    "url" VARCHAR(255) NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommentImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CommentImage_commentId_idx" ON "CommentImage"("commentId");

-- AddForeignKey
ALTER TABLE "CommentImage" ADD CONSTRAINT "CommentImage_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing single Comment.imageUrl values into CommentImage rows at position 0.
INSERT INTO "CommentImage" ("commentId", "url", "position")
SELECT "id", "imageUrl", 0
FROM "Comment"
WHERE "imageUrl" IS NOT NULL;
