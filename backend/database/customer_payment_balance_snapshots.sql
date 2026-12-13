ALTER TABLE customer_payments
  ADD COLUMN previous_due DECIMAL(12, 2) NULL AFTER payment_amount,
  ADD COLUMN current_due DECIMAL(12, 2) NULL AFTER previous_due;
