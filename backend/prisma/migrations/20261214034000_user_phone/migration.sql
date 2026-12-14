-- AlterTable
ALTER TABLE "User" ADD COLUMN "phone" VARCHAR(20);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
