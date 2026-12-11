-- AlterTable
ALTER TABLE "Comment" DROP COLUMN "authorName",
ADD COLUMN     "parentId" INTEGER;

-- AlterTable
ALTER TABLE "Post" DROP COLUMN "authorName";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "name",
ADD COLUMN     "displayName" VARCHAR(50) NOT NULL,
ADD COLUMN     "username" VARCHAR(20) NOT NULL;

-- CreateIndex
CREATE INDEX "Comment_parentId_idx" ON "Comment"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- AddForeignKey
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
