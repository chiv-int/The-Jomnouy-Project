-- Add login fields to User.
-- Existing rows get a placeholder email and an unusable password hash ('!'),
-- so the migration also works on a database that already has users.
-- (npm run db:seed replaces them with real argon2 hashes.)

-- AlterTable
ALTER TABLE "User" ADD COLUMN "email" VARCHAR(255),
ADD COLUMN "passwordHash" VARCHAR(255);

UPDATE "User" SET "email" = "username" || '@example.com', "passwordHash" = '!';

ALTER TABLE "User" ALTER COLUMN "email" SET NOT NULL,
ALTER COLUMN "passwordHash" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
