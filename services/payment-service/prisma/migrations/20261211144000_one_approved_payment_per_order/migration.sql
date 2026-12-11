ALTER TABLE "payments" ADD COLUMN "approved_order_id" TEXT;

CREATE UNIQUE INDEX "payments_approved_order_id_key" ON "payments"("approved_order_id");
