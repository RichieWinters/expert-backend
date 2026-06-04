/*
  Warnings:

  - The values [LOSS] on the enum `BetResult` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "BetResult_new" AS ENUM ('ACTIVE', 'WIN', 'LOSE', 'CANCELLED');
ALTER TABLE "public"."Bet" ALTER COLUMN "result" DROP DEFAULT;
ALTER TABLE "Bet" ALTER COLUMN "result" TYPE "BetResult_new" USING ("result"::text::"BetResult_new");
ALTER TYPE "BetResult" RENAME TO "BetResult_old";
ALTER TYPE "BetResult_new" RENAME TO "BetResult";
DROP TYPE "public"."BetResult_old";
ALTER TABLE "Bet" ALTER COLUMN "result" SET DEFAULT 'ACTIVE';
COMMIT;
