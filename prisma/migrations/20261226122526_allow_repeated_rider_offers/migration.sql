-- DropIndex
DROP INDEX "RiderOffer_orderId_riderId_key";

-- CreateIndex
CREATE INDEX "RiderOffer_orderId_riderId_status_idx" ON "RiderOffer"("orderId", "riderId", "status");
