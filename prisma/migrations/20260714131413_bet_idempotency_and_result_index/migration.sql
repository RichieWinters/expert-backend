-- AlterTable
ALTER TABLE "Bet" ADD COLUMN     "idempotencyKey" TEXT;

-- CreateIndex
CREATE INDEX "Bet_result_pandaMatchId_idx" ON "Bet"("result", "pandaMatchId");

-- CreateIndex
CREATE UNIQUE INDEX "Bet_userId_idempotencyKey_key" ON "Bet"("userId", "idempotencyKey");
