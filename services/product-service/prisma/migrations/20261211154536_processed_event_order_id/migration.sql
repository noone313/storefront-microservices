-- AlterTable
ALTER TABLE "processed_events" ADD COLUMN     "order_id" TEXT;

-- CreateIndex
CREATE INDEX "processed_events_order_id_type_idx" ON "processed_events"("order_id", "type");
