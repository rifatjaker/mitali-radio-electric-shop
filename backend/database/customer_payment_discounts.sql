ALTER TABLE customer_payments
  ADD COLUMN discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0 AFTER payment_amount;
