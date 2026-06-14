/*
  Warnings:

  - You are about to drop the column `code` on the `EmailOtp` table. All the data in the column will be lost.
  - Added the required column `codeHash` to the `EmailOtp` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "EmailOtp" DROP COLUMN "code",
ADD COLUMN     "codeHash" TEXT NOT NULL;
