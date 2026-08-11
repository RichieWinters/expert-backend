-- CreateEnum
CREATE TYPE "ThemePreference" AS ENUM ('LIGHT', 'DARK', 'SYSTEM');

-- CreateEnum
CREATE TYPE "LanguagePreference" AS ENUM ('EN', 'RU', 'AR');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "language" "LanguagePreference" NOT NULL DEFAULT 'EN',
ADD COLUMN     "theme" "ThemePreference" NOT NULL DEFAULT 'SYSTEM';
