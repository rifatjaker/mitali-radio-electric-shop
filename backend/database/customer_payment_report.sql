-- Run once on existing databases before deploying the customer payment report.
ALTER TABLE customer_payments
  ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  AFTER created_at;

UPDATE customer_payments SET updated_at = created_at;
